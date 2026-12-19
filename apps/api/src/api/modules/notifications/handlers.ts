import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import type { Response } from "express";
import type { z } from "zod";
import { type Db, db, schema } from "../../../core/db/index.js";
import { publish } from "../../../core/events.js";
import { enqueue } from "../../../core/jobs.js";
import { recordAndCheckNotifications } from "../../../core/limits.js";
import { PRESENCE_STALE_SECONDS } from "../../../core/presence.js";
import {
	type ApiKeyAuth,
	first,
	type UserAuth,
} from "../../http/auth-context.js";
import { toPage } from "../../http/pagination.js";
import { loadProject } from "../projects/handlers.js";
import type { projectParams } from "../projects/schemas.js";
import { filterNotifications } from "./filters.js";
import { claimIdempotencyKey, saveIdempotentResponse } from "./idempotency.js";
import type {
	broadcastBody,
	broadcastResponse,
	listQuery,
	notificationParams,
	projectNotificationParams,
	sendBody,
	sendHeaders,
	sendResponse,
} from "./schemas.js";

const { notifications, pushSubscriptions } = schema;
const cols = {
	id: notifications.id,
	projectId: notifications.projectId,
	userId: notifications.userId,
	category: notifications.category,
	payload: notifications.payload,
	metadata: notifications.metadata,
	webPushSubscriptions: notifications.webPushSubscriptions,
	createdAt: notifications.createdAt,
	seenAt: notifications.seenAt,
	readAt: notifications.readAt,
	archivedAt: notifications.archivedAt,
};
type ListQuery = z.output<typeof listQuery>;
type SendResponse = z.input<typeof sendResponse>;
type BroadcastResponse = z.input<typeof broadcastResponse>;

// ---------- shared queries (always scoped to one project)

async function list(projectId: string, q: ListQuery) {
	const rows = await db
		.select(cols)
		.from(notifications)
		.where(
			and(
				filterNotifications(projectId, q),
				q.cursor ? lt(notifications.id, q.cursor) : undefined,
			),
		)
		.orderBy(desc(notifications.id))
		.limit(q.limit + 1);
	return toPage(rows, q.limit);
}

const byId = (projectId: string, id: string) =>
	and(eq(notifications.projectId, projectId), eq(notifications.id, id));

async function get(projectId: string, id: string) {
	return first(
		await db.select(cols).from(notifications).where(byId(projectId, id)),
	);
}

// ---------- API key (server-to-server)

/** Inserts one notification per user, honoring an optional idempotency key. */
async function send(
	{ projectId, organizationId }: { projectId: string; organizationId: string },
	body: z.output<typeof sendBody>,
	key?: string,
): Promise<{ response: SendResponse; replayed: boolean }> {
	return db.transaction(async (txn) => {
		const tx = txn as unknown as Db;
		if (key) {
			const claim = await claimIdempotencyKey<SendResponse>(
				tx,
				projectId,
				key,
				body,
			);
			if (claim.kind === "replay")
				return { response: claim.response, replayed: true };
		}

		const { overageUnits } = await recordAndCheckNotifications(
			tx,
			organizationId,
			body.userIds.length,
		);
		if (overageUnits > 0) {
			await enqueue(tx, "report_overage", {
				organizationId,
				units: overageUnits,
				eventId: randomUUID(),
				timestamp: new Date().toISOString(),
			});
		}

		const subCounts = new Map<string, number>();
		if (body.webPush) {
			const counts = await tx
				.select({
					userId: pushSubscriptions.userId,
					count: sql<number>`count(*)::int`,
				})
				.from(pushSubscriptions)
				.where(
					and(
						eq(pushSubscriptions.projectId, projectId),
						inArray(pushSubscriptions.userId, body.userIds),
					),
				)
				.groupBy(pushSubscriptions.userId);
			for (const r of counts) subCounts.set(r.userId, r.count);
		}

		const data = await tx
			.insert(notifications)
			.values(
				body.userIds.map((userId) => ({
					organizationId,
					projectId,
					userId,
					category: body.category ?? null,
					payload: body.payload,
					metadata: body.metadata,
					webPushSubscriptions: body.webPush
						? (subCounts.get(userId) ?? 0)
						: null,
				})),
			)
			.returning({ id: notifications.id, userId: notifications.userId });
		await enqueue(tx, "deliver_notifications", {
			projectId,
			notificationIds: data.map((row) => row.id),
			webPush: body.webPush,
		});

		const subscriptions = [...subCounts.values()].reduce((a, b) => a + b, 0);
		const response: SendResponse = {
			data,
			webPush: { requested: body.webPush, subscriptions },
		};
		if (key) await saveIdempotentResponse(tx, projectId, key, response);
		return { response, replayed: false };
	});
}

/**
 * Sends one notification to every user the project knows right now: anyone
 * who was sent a notification before, has a push subscription, or has an open
 * stream. Users who show up later don't get a copy.
 *
 * Delivered over SSE only, never web push, with one realtime event for the
 * whole project instead of one per user: each API process pushes to its own
 * connected users, and everyone else reads their copy from the inbox later.
 */
async function broadcast(
	{ projectId, organizationId }: { projectId: string; organizationId: string },
	body: z.output<typeof broadcastBody>,
	key?: string,
): Promise<{ response: BroadcastResponse; replayed: boolean }> {
	return db.transaction(async (txn) => {
		const tx = txn as unknown as Db;
		if (key) {
			const claim = await claimIdempotencyKey<BroadcastResponse>(
				tx,
				projectId,
				key,
				{ broadcast: body },
			);
			if (claim.kind === "replay")
				return { response: claim.response, replayed: true };
		}

		const [sent] = (await tx.execute(sql`
			with inserted as (
				insert into notifications (organization_id, project_id, user_id, category, payload, metadata)
				select ${organizationId}::uuid, ${projectId}::uuid, audience.user_id,
					${body.category ?? null}, ${JSON.stringify(body.payload)}::jsonb, ${JSON.stringify(body.metadata)}::jsonb
				from (
					select user_id from notifications where project_id = ${projectId}
					union
					select user_id from push_subscriptions where project_id = ${projectId}
					union
					select user_id from presence where project_id = ${projectId}
						and last_seen_at > now() - make_interval(secs => ${PRESENCE_STALE_SECONDS})
				) audience
				returning id, created_at
			)
			-- uuid has no min/max; its text form sorts the same way.
			select count(*)::int as recipients,
				min(id::text) as from_id, max(id::text) as to_id,
				-- text keeps the microseconds a JS Date would drop
				min(created_at)::text as created_at
			from inserted
		`)) as unknown as {
			recipients: number;
			from_id: string | null;
			to_id: string | null;
			created_at: string | null;
		}[];

		const recipients = sent?.recipients ?? 0;
		const { overageUnits } = await recordAndCheckNotifications(
			tx,
			organizationId,
			recipients,
		);
		if (overageUnits > 0) {
			await enqueue(tx, "report_overage", {
				organizationId,
				units: overageUnits,
				eventId: randomUUID(),
				timestamp: new Date().toISOString(),
			});
		}
		if (sent?.from_id && sent.to_id && sent.created_at) {
			await publish(tx, {
				type: "broadcast.created",
				projectId,
				fromId: sent.from_id,
				toId: sent.to_id,
				createdAt: sent.created_at,
			});
		}

		const response = { recipients };
		if (key) await saveIdempotentResponse(tx, projectId, key, response);
		return { response, replayed: false };
	});
}

export async function broadcastNotification({
	auth,
	body,
	headers,
	res,
}: {
	res: Response;
	auth: ApiKeyAuth;
	body: z.output<typeof broadcastBody>;
	headers: z.output<typeof sendHeaders>;
}) {
	const { response, replayed } = await broadcast(
		auth,
		body,
		headers["idempotency-key"],
	);
	if (replayed) res.setHeader("Idempotent-Replayed", "true");
	return response;
}

export async function sendNotification({
	auth,
	body,
	headers,
	res,
}: {
	res: Response;
	auth: ApiKeyAuth;
	body: z.output<typeof sendBody>;
	headers: z.output<typeof sendHeaders>;
}) {
	const { response, replayed } = await send(
		auth,
		body,
		headers["idempotency-key"],
	);
	if (replayed) res.setHeader("Idempotent-Replayed", "true");
	return response;
}

export async function listNotifications({
	auth,
	query,
}: {
	auth: ApiKeyAuth;
	query: ListQuery;
}) {
	return list(auth.projectId, query);
}

export async function getNotification({
	auth,
	params,
}: {
	auth: ApiKeyAuth;
	params: z.output<typeof notificationParams>;
}) {
	return get(auth.projectId, params.notificationId);
}

export async function deleteNotification({
	auth,
	params,
}: {
	auth: ApiKeyAuth;
	params: z.output<typeof notificationParams>;
}) {
	first(
		await db
			.delete(notifications)
			.where(byId(auth.projectId, params.notificationId))
			.returning({ id: notifications.id }),
	);
}

// ---------- dashboard (user token)

/** Test sends from the dashboard. Same behavior as the API key endpoint. */
export async function sendProjectNotification({
	auth,
	params,
	body,
}: {
	auth: UserAuth;
	params: z.output<typeof projectParams>;
	body: z.output<typeof sendBody>;
}) {
	const project = await loadProject(auth, params.projectId);
	const { response } = await send(
		{ projectId: project.id, organizationId: project.organizationId },
		body,
	);
	return response;
}

export async function listProjectNotifications({
	auth,
	params,
	query,
}: {
	auth: UserAuth;
	params: z.output<typeof projectParams>;
	query: ListQuery;
}) {
	const project = await loadProject(auth, params.projectId);
	return list(project.id, query);
}

export async function getProjectNotification({
	auth,
	params,
}: {
	auth: UserAuth;
	params: z.output<typeof projectNotificationParams>;
}) {
	const project = await loadProject(auth, params.projectId);
	return get(project.id, params.notificationId);
}

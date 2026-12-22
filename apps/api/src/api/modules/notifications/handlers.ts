import { randomUUID } from "node:crypto";
import { and, countDistinct, desc, eq, inArray, lt, sql } from "drizzle-orm";
import type { Response } from "express";
import type { z } from "zod";
import { type Db, db, schema } from "../../../core/db/index.js";
import { publish } from "../../../core/events.js";
import { enqueue } from "../../../core/jobs.js";
import {
	assertNotOverLimit,
	recordAndCheckNotifications,
} from "../../../core/limits.js";
import { presenceIsLive } from "../../../core/presence.js";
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

const { notifications, presence, pushSubscriptions } = schema;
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

		await assertNotOverLimit(tx, organizationId, body.userIds.length);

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

		// Update the usage counter last so the usage_monthly row lock is held
		// only until commit (429 still rolls back the entire transaction).
		await recordAndCheckNotifications(tx, organizationId, body.userIds.length);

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
 * Sends a toast to every user connected right now, without storing anything:
 * it is not in the inbox, counts or history, and offline users miss it. One
 * realtime event covers the whole project, and each API process pushes to its
 * own connected users, so the cost doesn't grow with the number of users.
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

		await assertNotOverLimit(tx, organizationId);

		const [online] = await tx
			.select({ users: countDistinct(presence.userId) })
			.from(presence)
			.where(and(eq(presence.projectId, projectId), presenceIsLive));
		// Presence can lag behind a stream that just opened, so publish even at 0.
		await publish(tx, {
			type: "toast.created",
			projectId,
			toast: {
				id: randomUUID(),
				category: body.category ?? null,
				payload: body.payload,
				metadata: body.metadata,
				createdAt: new Date().toISOString(),
			},
		});

		const recipients = online?.users ?? 0;
		await recordAndCheckNotifications(tx, organizationId, recipients);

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

import {
	and,
	asc,
	between,
	desc,
	eq,
	gt,
	inArray,
	isNotNull,
	isNull,
	lt,
	type SQL,
	sql,
} from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { db, schema } from "../../../core/db/index.js";
import type { Recipient } from "../../../realtime/hub.js";

/**
 * Inbox data access, always scoped to one recipient (project + end user).
 * Shared by the REST handlers, the SSE stream and the realtime hub.
 */

const { notifications: n } = schema;

export const inboxColumns = {
	id: n.id,
	category: n.category,
	payload: n.payload,
	metadata: n.metadata,
	createdAt: n.createdAt,
	seenAt: n.seenAt,
	readAt: n.readAt,
	archivedAt: n.archivedAt,
};

export type InboxStatus = "inbox" | "unread" | "archived";

const of = (to: Recipient) =>
	and(eq(n.projectId, to.projectId), eq(n.userId, to.userId));

const statusFilter: Record<InboxStatus, SQL | undefined> = {
	inbox: isNull(n.archivedAt),
	unread: and(isNull(n.archivedAt), isNull(n.readAt)),
	archived: isNotNull(n.archivedAt),
};

/** Sets a timestamp once (keeps the first time), or clears it. */
const stamp = (col: AnyPgColumn, on: boolean) =>
	on ? sql`coalesce(${col}, now())` : null;

export function listItems(
	to: Recipient,
	q: {
		status: InboxStatus;
		category?: string | undefined;
		cursor?: string | undefined;
		limit: number;
	},
) {
	return db
		.select(inboxColumns)
		.from(n)
		.where(
			and(
				of(to),
				statusFilter[q.status],
				q.category ? eq(n.category, q.category) : undefined,
				q.cursor ? lt(n.id, q.cursor) : undefined,
			),
		)
		.orderBy(desc(n.id))
		.limit(q.limit);
}

/** Specific notifications, oldest first (for pushing new ones). */
export function itemsByIds(to: Recipient, ids: string[]) {
	return db
		.select(inboxColumns)
		.from(n)
		.where(and(of(to), inArray(n.id, ids)))
		.orderBy(asc(n.id));
}

/** Non-archived notifications created after `afterId`, oldest first (SSE catch-up). */
export function itemsAfter(to: Recipient, afterId: string, limit: number) {
	return db
		.select(inboxColumns)
		.from(n)
		.where(and(of(to), isNull(n.archivedAt), gt(n.id, afterId)))
		.orderBy(asc(n.id))
		.limit(limit);
}

export async function counts(to: Recipient) {
	const [row] = await db
		.select({
			unread: sql<number>`(count(*) filter (where ${isNull(n.readAt)}))::int`,
			unseen: sql<number>`(count(*) filter (where ${isNull(n.seenAt)}))::int`,
		})
		.from(n)
		.where(and(of(to), isNull(n.archivedAt)));
	return row ?? { unread: 0, unseen: 0 };
}
export type InboxCounts = Awaited<ReturnType<typeof counts>>;

/** counts() for many users of one project in one query. */
export async function countsByUser(projectId: string, userIds: string[]) {
	const rows = await db
		.select({
			userId: n.userId,
			unread: sql<number>`(count(*) filter (where ${isNull(n.readAt)}))::int`,
			unseen: sql<number>`(count(*) filter (where ${isNull(n.seenAt)}))::int`,
		})
		.from(n)
		.where(
			and(
				eq(n.projectId, projectId),
				inArray(n.userId, userIds),
				isNull(n.archivedAt),
			),
		)
		.groupBy(n.userId);
	const byUser = new Map<string, InboxCounts>(
		userIds.map((id) => [id, { unread: 0, unseen: 0 }]),
	);
	for (const { userId, ...c } of rows) byUser.set(userId, c);
	return byUser;
}

/**
 * The listed users' copies of one broadcast. Its rows came from one INSERT, so
 * they share created_at and their ids fall in [fromId, toId].
 */
export async function broadcastItems(
	b: { projectId: string; fromId: string; toId: string; createdAt: string },
	userIds: string[],
) {
	const rows = await db
		.select({ userId: n.userId, ...inboxColumns })
		.from(n)
		.where(
			and(
				eq(n.projectId, b.projectId),
				inArray(n.userId, userIds),
				between(n.id, b.fromId, b.toId),
				sql`${n.createdAt} = ${b.createdAt}::timestamptz`,
			),
		);
	return new Map(rows.map(({ userId, ...item }) => [userId, item]));
}
export type InboxItem = Awaited<ReturnType<typeof itemsByIds>>[number];

export function updateItem(
	to: Recipient,
	id: string,
	change: {
		seen?: boolean | undefined;
		read?: boolean | undefined;
		archived?: boolean | undefined;
	},
) {
	const seen = change.read === true ? true : change.seen; // read implies seen
	return db
		.update(n)
		.set({
			...(seen !== undefined && { seenAt: stamp(n.seenAt, seen) }),
			...(change.read !== undefined && {
				readAt: stamp(n.readAt, change.read),
			}),
			...(change.archived !== undefined && {
				archivedAt: stamp(n.archivedAt, change.archived),
			}),
		})
		.where(and(of(to), eq(n.id, id)))
		.returning(inboxColumns);
}

export async function markAll(
	to: Recipient,
	action: "seen" | "read" | "archived",
	category?: string | undefined,
) {
	const update = {
		seen: { set: { seenAt: stamp(n.seenAt, true) }, pending: isNull(n.seenAt) },
		read: {
			set: { seenAt: stamp(n.seenAt, true), readAt: stamp(n.readAt, true) },
			pending: isNull(n.readAt),
		},
		archived: {
			set: { archivedAt: stamp(n.archivedAt, true) },
			pending: isNull(n.archivedAt),
		},
	}[action];
	const rows = await db
		.update(n)
		.set(update.set)
		.where(
			and(
				of(to),
				isNull(n.archivedAt),
				update.pending,
				category ? eq(n.category, category) : undefined,
			),
		)
		.returning({ id: n.id });
	return rows.length;
}

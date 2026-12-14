import { sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "./db/index.js";

/**
 * Realtime events travel over Postgres LISTEN/NOTIFY (no Redis). Payloads carry
 * ids only: NOTIFY is capped at 8000 bytes, and the database row stays the
 * source of truth. Every API process listens and pushes to its own SSE clients.
 */
export const REALTIME_CHANNEL = "tinypush_realtime";

const recipient = { projectId: z.uuid(), userId: z.string() };

export const realtimeEvent = z.discriminatedUnion("type", [
	/** New notifications for one user (published by the worker on delivery). */
	z.object({
		type: z.literal("notification.created"),
		...recipient,
		notificationIds: z.array(z.uuid()).min(1),
	}),
	/**
	 * A broadcast was stored: one row per known user, all created at
	 * `createdAt` with ids in [fromId, toId]. One event for the whole project;
	 * each API process loads the rows of its own connected users.
	 */
	z.object({
		type: z.literal("broadcast.created"),
		projectId: z.uuid(),
		fromId: z.uuid(),
		toId: z.uuid(),
		createdAt: z.string(),
	}),
	/** Read / seen / archived state changed (published by the inbox API), so other tabs re-sync. */
	z.object({ type: z.literal("inbox.changed"), ...recipient }),
]);
export type RealtimeEvent = z.infer<typeof realtimeEvent>;

/**
 * Publishes an event. Inside a transaction, Postgres delivers it only on commit,
 * so listeners never see events for rolled-back writes.
 */
export async function publish(db: Db, event: RealtimeEvent) {
	await db.execute(
		sql`select pg_notify(${REALTIME_CHANNEL}, ${JSON.stringify(event)})`,
	);
}

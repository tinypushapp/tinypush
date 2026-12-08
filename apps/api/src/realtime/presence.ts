import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Db } from "../core/db/index.js";
import { schema } from "../core/db/index.js";
import { PRESENCE_HEARTBEAT_SECONDS } from "../core/presence.js";
import type { Recipient } from "./hub.js";

const { presence } = schema;

/**
 * Mirrors this instance's open SSE connections into the `presence` table so
 * any instance (e.g. serving the dashboard) can see who is online cluster-wide.
 *
 * Writes are best-effort: a failed write must never break a user's stream.
 */
export class PresenceTracker {
	readonly instanceId = randomUUID();
	private timer: ReturnType<typeof setInterval> | undefined;
	/** Pending inserts, so a fast disconnect can't delete before its insert lands. */
	private readonly inserts = new Map<string, Promise<unknown>>();

	constructor(
		private readonly db: Db,
		private readonly onError: (e: unknown) => void = console.error,
	) {}

	connected(connectionId: string, to: Recipient) {
		const insert = this.db
			.insert(presence)
			.values({
				connectionId,
				instanceId: this.instanceId,
				projectId: to.projectId,
				userId: to.userId,
			})
			.catch(this.onError)
			.finally(() => this.inserts.delete(connectionId));
		this.inserts.set(connectionId, insert);
	}

	disconnected(connectionId: string) {
		const pending = this.inserts.get(connectionId) ?? Promise.resolve();
		pending
			.then(() =>
				this.db.delete(presence).where(eq(presence.connectionId, connectionId)),
			)
			.catch(this.onError);
	}

	/** Resolves once every pending write has settled (used by tests and shutdown). */
	async flush() {
		await Promise.all(this.inserts.values());
	}

	/** One UPDATE per interval refreshes every connection this instance holds. */
	async heartbeat() {
		await this.db
			.update(presence)
			.set({ lastSeenAt: new Date() })
			.where(eq(presence.instanceId, this.instanceId));
	}

	start() {
		this.timer = setInterval(
			() => this.heartbeat().catch(this.onError),
			PRESENCE_HEARTBEAT_SECONDS * 1000,
		);
		this.timer.unref();
	}

	/** Removes this instance's rows (on shutdown). */
	async stop() {
		clearInterval(this.timer);
		await this.db
			.delete(presence)
			.where(eq(presence.instanceId, this.instanceId));
	}
}

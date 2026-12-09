import { randomUUID } from "node:crypto";
import { hostname } from "node:os";
import { eq, gt, lt, sql } from "drizzle-orm";
import { type Db, schema } from "./db/index.js";

/** Every process refreshes its row this often... */
export const INSTANCE_HEARTBEAT_SECONDS = 15;
/** ...and a row not refreshed for this long (3 missed beats) means the process is gone. */
export const INSTANCE_STALE_SECONDS = 45;

const i = schema.instances;
const cutoff = sql`now() - make_interval(secs => ${INSTANCE_STALE_SECONDS})`;
export const instanceIsLive = gt(i.lastSeenAt, cutoff);
export const instanceIsStale = lt(i.lastSeenAt, cutoff);

export type InstanceKind = (typeof i.kind.enumValues)[number];

/**
 * Registers this process in `instances` and keeps its row fresh, so the
 * dashboard can tell whether a worker is running. Best-effort: a failed write
 * is logged and retried on the next beat, and never stops the process.
 */
export class InstanceHeartbeat {
	readonly id = randomUUID();
	private timer: ReturnType<typeof setInterval> | undefined;

	constructor(
		private readonly db: Db,
		private readonly kind: InstanceKind,
		private readonly onError: (e: unknown) => void = console.error,
	) {}

	/** Upsert, so a row pruned during a long DB outage comes back on the next beat. */
	async beat() {
		await this.db
			.insert(i)
			.values({
				id: this.id,
				kind: this.kind,
				hostname: hostname(),
				pid: process.pid,
			})
			.onConflictDoUpdate({ target: i.id, set: { lastSeenAt: sql`now()` } });
	}

	start() {
		void this.beat().catch(this.onError);
		this.timer = setInterval(
			() => this.beat().catch(this.onError),
			INSTANCE_HEARTBEAT_SECONDS * 1000,
		);
		this.timer.unref();
	}

	/** Removes this process's row (on clean shutdown). */
	async stop() {
		clearInterval(this.timer);
		await this.db.delete(i).where(eq(i.id, this.id)).catch(this.onError);
	}
}

import { count, max, sql } from "drizzle-orm";
import type { z } from "zod";
import { config } from "../../../core/config.js";
import { db, schema } from "../../../core/db/index.js";
import { instanceIsLive } from "../../../core/instances.js";
import type { healthResponse } from "./schemas.js";

type Health = z.input<typeof healthResponse>;
type Status = Health["status"];

/** A ready job waiting longer than this means the worker is behind or stuck. */
export const QUEUE_WARN_SECONDS = 60;

const { instances: i } = schema;
const rank: Record<Status, number> = { ok: 0, warn: 1, down: 2 };
const worst = (...s: Status[]) =>
	s.reduce((a, b) => (rank[b] > rank[a] ? b : a), "ok");

/** One row per kind: live instances and the latest heartbeat, live or not. */
async function instanceStats() {
	const rows = await db
		.select({
			kind: i.kind,
			live: sql<number>`(${count()} filter (where ${instanceIsLive}))::int`,
			lastSeenAt: max(i.lastSeenAt),
		})
		.from(i)
		.groupBy(i.kind);
	const of = (kind: string) =>
		rows.find((r) => r.kind === kind) ?? { live: 0, lastSeenAt: null };
	return { api: of("api"), worker: of("worker") };
}

/** graphile-worker's public `jobs` view. A job is ready when unlocked, due and not out of attempts. */
async function queueStats() {
	const ready = sql`locked_at is null and attempts < max_attempts and run_at <= now()`;
	const [row] = (await db.execute(sql`
		select
			(count(*) filter (where ${ready}))::int as queued,
			(count(*) filter (where locked_at is not null))::int as running,
			(count(*) filter (where locked_at is null and attempts > 0 and attempts < max_attempts))::int as retrying,
			(count(*) filter (where attempts >= max_attempts))::int as failed,
			min(run_at) filter (where ${ready}) as oldest_queued_at,
			extract(epoch from now() - min(run_at) filter (where ${ready}))::float8 as oldest_queued_seconds
		from graphile_worker.jobs
	`)) as unknown as {
		queued: number;
		running: number;
		retrying: number;
		failed: number;
		oldest_queued_at: string | Date | null;
		oldest_queued_seconds: number | null;
	}[];
	return row;
}

/**
 * System health for the dashboard. Answers even when Postgres is down (auth is
 * JWT-only), so the card can say *what* is broken instead of failing.
 */
export async function getSystemHealth(): Promise<Health> {
	const checkedAt = new Date();
	const started = performance.now();
	try {
		await db.execute(sql`select 1`);
	} catch (e) {
		const unknown = { status: "down" as const, instances: 0 };
		return {
			status: "down",
			edition: config.edition,
			checkedAt,
			api: { status: "ok", instances: 1 },
			database: {
				status: "down",
				latencyMs: null,
				error: e instanceof Error ? e.message : String(e),
			},
			worker: { ...unknown, lastSeenAt: null },
			queue: {
				status: "down",
				queued: 0,
				running: 0,
				retrying: 0,
				failed: 0,
				oldestQueuedAt: null,
				oldestQueuedSeconds: null,
			},
		};
	}
	const latencyMs = Math.round((performance.now() - started) * 10) / 10;

	const [inst, q] = await Promise.all([instanceStats(), queueStats()]);
	const workerStatus: Status = inst.worker.live > 0 ? "ok" : "down";
	const waited = q?.oldest_queued_seconds ?? null;
	// Failed jobs are shown but don't change the status: they stay until removed.
	const queueStatus: Status =
		waited !== null && waited > QUEUE_WARN_SECONDS ? "warn" : "ok";

	const result: Health = {
		status: "ok",
		edition: config.edition,
		checkedAt,
		// This server is answering, so at least one API instance is up (tests don't heartbeat).
		api: { status: "ok", instances: Math.max(inst.api.live, 1) },
		database: { status: "ok", latencyMs, error: null },
		worker: {
			status: workerStatus,
			instances: inst.worker.live,
			lastSeenAt: inst.worker.lastSeenAt,
		},
		queue: {
			status: queueStatus,
			queued: q?.queued ?? 0,
			running: q?.running ?? 0,
			retrying: q?.retrying ?? 0,
			failed: q?.failed ?? 0,
			oldestQueuedAt: q?.oldest_queued_at ? new Date(q.oldest_queued_at) : null,
			oldestQueuedSeconds: waited === null ? null : Math.round(waited),
		},
	};
	result.status = worst(
		result.api.status,
		result.database.status,
		result.worker.status,
		result.queue.status,
	);
	return result;
}

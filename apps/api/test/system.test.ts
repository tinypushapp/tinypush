import { sql } from "drizzle-orm";
import request from "supertest";
import { describe, expect, vi } from "vitest";
import { type Db, schema } from "../src/core/db/index.js";
import { InstanceHeartbeat } from "../src/core/instances.js";
import { test } from "./helpers/db.js";
import { signup } from "./helpers/fixtures.js";

const HEALTH = "/v1/system/health";
const ago = (seconds: number) => new Date(Date.now() - seconds * 1000);

const addWorker = (tx: Db, lastSeenAt = new Date()) =>
	tx.insert(schema.instances).values({
		id: crypto.randomUUID(),
		kind: "worker",
		hostname: "test",
		pid: 1,
		lastSeenAt,
	});

/** Adds a job that has been ready to run for `seconds`; returns its id. */
async function addReadyJob(tx: Db, seconds: number) {
	const [row] = (await tx.execute(
		sql`select (graphile_worker.add_job('deliver_notifications', '{}'::json, run_at => now() - make_interval(secs => ${seconds}))).id::text as id`,
	)) as unknown as { id: string }[];
	return row?.id;
}

describe("system health", () => {
	test("needs a dashboard token", async ({ app }) => {
		const { as } = await signup(app);
		expect((await as.get(HEALTH)).status).toBe(200);
		const res = await request(app).get(HEALTH);
		expect(res.status).toBe(401);
	});

	test("reports the worker down when no worker has a heartbeat", async ({
		app,
	}) => {
		const { as } = await signup(app);
		const res = await as.get(HEALTH);
		expect(res.body).toMatchObject({
			status: "down",
			api: { status: "ok" },
			database: { status: "ok", error: null },
			worker: { status: "down", instances: 0, lastSeenAt: null },
		});
		expect(res.body.database.latencyMs).toBeGreaterThanOrEqual(0);
	});

	test("is ok with a live worker and an empty queue", async ({ app, tx }) => {
		const { as } = await signup(app);
		await addWorker(tx);
		const res = await as.get(HEALTH);
		expect(res.body).toMatchObject({
			status: "ok",
			worker: { status: "ok", instances: 1 },
			queue: { status: "ok", queued: 0, oldestQueuedAt: null },
		});
	});

	test("a worker that stopped heartbeating is down, but its last beat is kept", async ({
		app,
		tx,
	}) => {
		const { as } = await signup(app);
		const last = ago(120);
		await addWorker(tx, last);
		const res = await as.get(HEALTH);
		expect(res.body.worker).toMatchObject({ status: "down", instances: 0 });
		expect(new Date(res.body.worker.lastSeenAt).getTime()).toBeCloseTo(
			last.getTime(),
			-3,
		);
	});

	test("warns when the oldest ready job has waited over a minute", async ({
		app,
		tx,
	}) => {
		const { as } = await signup(app);
		await addWorker(tx);
		await addReadyJob(tx, 5);
		let res = await as.get(HEALTH);
		expect(res.body.queue).toMatchObject({ status: "ok", queued: 1 });

		await addReadyJob(tx, 300);
		res = await as.get(HEALTH);
		expect(res.body.status).toBe("warn");
		expect(res.body.queue).toMatchObject({ status: "warn", queued: 2 });
		expect(res.body.queue.oldestQueuedSeconds).toBeGreaterThanOrEqual(300);
	});

	test("counts failed jobs without changing the status", async ({
		app,
		tx,
	}) => {
		const { as } = await signup(app);
		await addWorker(tx);
		// Two statements: an UPDATE can't see a row inserted by its own subquery.
		const id = await addReadyJob(tx, 0);
		await tx.execute(
			sql`update graphile_worker._private_jobs set attempts = max_attempts where id = ${id}`,
		);
		const res = await as.get(HEALTH);
		expect(res.body.queue).toMatchObject({
			status: "ok",
			queued: 0,
			failed: 1,
		});
	});
});

describe("instance heartbeat", () => {
	test("registers, refreshes and removes its row", async ({ tx }) => {
		const onError = vi.fn();
		const hb = new InstanceHeartbeat(tx, "worker", onError);
		const row = async () =>
			(await tx.select().from(schema.instances)).find((r) => r.id === hb.id);

		await hb.beat();
		const first = await row();
		expect(first).toMatchObject({ kind: "worker", pid: process.pid });

		await tx
			.update(schema.instances)
			.set({ lastSeenAt: ago(600) })
			.where(sql`id = ${hb.id}`);
		await hb.beat(); // upsert refreshes it
		expect((await row())?.lastSeenAt.getTime()).toBeGreaterThan(
			ago(60).getTime(),
		);

		await hb.stop();
		expect(await row()).toBeUndefined();
		expect(onError).not.toHaveBeenCalled();
	});
});

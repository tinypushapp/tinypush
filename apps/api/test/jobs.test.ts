import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { JobHelpers } from "graphile-worker";
import { describe, expect, vi } from "vitest";
import { type Db, dbContext } from "../src/core/db/index.js";
import { deliverNotifications } from "../src/worker/tasks/deliver-notifications.js";
import { test } from "./helpers/db.js";
import { seedProject } from "./helpers/fixtures.js";

const body = { userIds: ["u1", "u2"], payload: { title: "Hi" } };

// The public `jobs` view hides payloads, so tests read the internal tables.
const queuedJobs = async (tx: Db, projectId: string) =>
	(await tx.execute(
		sql`select t.identifier as task, j.payload from graphile_worker._private_jobs j join graphile_worker._private_tasks t on t.id = j.task_id where j.payload->>'projectId' = ${projectId} order by j.id`,
	)) as unknown as {
		task: string;
		payload: { projectId: string; notificationIds: string[] };
	}[];

/** Runs a task the way the worker would, but inside the test transaction. */
async function runTask(tx: Db, payload: unknown) {
	const logger = { info: vi.fn(), warn: vi.fn() };
	await dbContext.run(tx, () =>
		deliverNotifications(payload, { logger } as unknown as JobHelpers),
	);
	return logger;
}

describe("enqueueing", () => {
	test("a send enqueues one delivery job with all its notification ids", async ({
		app,
		tx,
	}) => {
		const { api, projectId } = await seedProject(app, tx);
		const res = await api.post("/v1/notifications").send(body);

		const jobs = await queuedJobs(tx, projectId);
		expect(jobs).toHaveLength(1);
		expect(jobs[0]).toEqual({
			task: "deliver_notifications",
			payload: {
				projectId,
				notificationIds: res.body.data.map((n: { id: string }) => n.id),
				webPush: false,
			},
		});
	});

	test("an idempotent replay does not enqueue again", async ({ app, tx }) => {
		const { api, projectId } = await seedProject(app, tx);
		await api.post("/v1/notifications").set("Idempotency-Key", "k").send(body);
		await api.post("/v1/notifications").set("Idempotency-Key", "k").send(body);
		expect(await queuedJobs(tx, projectId)).toHaveLength(1);
	});

	test("a rejected send enqueues nothing", async ({ app, tx }) => {
		const { api, projectId } = await seedProject(app, tx);
		await api.post("/v1/notifications").send({ userIds: [] });
		expect(await queuedJobs(tx, projectId)).toHaveLength(0);
	});
});

describe("deliver_notifications task", () => {
	test("publishes one event per recipient", async ({ app, tx }) => {
		const { api, projectId } = await seedProject(app, tx);
		await api.post("/v1/notifications").send(body);
		const [job] = await queuedJobs(tx, projectId);

		const logger = await runTask(tx, job?.payload);
		// The events themselves are covered end to end in realtime.test.ts.
		expect(logger.info).toHaveBeenCalledWith(
			expect.stringMatching(/delivered 2 notification\(s\) to 2 user\(s\)/),
		);
		expect(logger.warn).not.toHaveBeenCalled();
	});

	test("warns about notifications deleted before delivery", async ({
		app,
		tx,
	}) => {
		const { projectId } = await seedProject(app, tx);
		const logger = await runTask(tx, {
			projectId,
			notificationIds: [randomUUID()],
		});
		expect(logger.warn).toHaveBeenCalledOnce();
		expect(logger.info).toHaveBeenCalledWith(
			expect.stringMatching(/delivered 0 notification/),
		);
	});

	test("rejects a malformed payload, so the job fails instead of silently passing", async ({
		tx,
	}) => {
		await expect(runTask(tx, { projectId: "nope" })).rejects.toThrow();
	});
});

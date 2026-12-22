import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { describe, expect } from "vitest";
import { type Db, schema } from "../src/core/db/index.js";
import { test } from "./helpers/db.js";
import { seedProject } from "./helpers/fixtures.js";

const payload = { title: "We're live" };

const queuedJobs = async (tx: Db, projectId: string) =>
	(await tx.execute(
		sql`select t.identifier as task, j.payload from graphile_worker._private_jobs j join graphile_worker._private_tasks t on t.id = j.task_id where j.payload->>'projectId' = ${projectId} order by j.id`,
	)) as unknown as {
		task: string;
		payload: {
			projectId: string;
			notificationIds: string[];
		};
	}[];

const subscribe = (tx: Db, projectId: string, userId: string) =>
	tx.insert(schema.pushSubscriptions).values({
		projectId,
		userId,
		endpoint: `https://push.example.com/${randomUUID()}`,
		p256dh: "p",
		auth: "a",
	});

const connect = (
	tx: Db,
	projectId: string,
	userId: string,
	lastSeenAt?: Date,
) =>
	tx.insert(schema.presence).values({
		connectionId: randomUUID(),
		instanceId: "test",
		projectId,
		userId,
		...(lastSeenAt && { lastSeenAt }),
	});

describe("broadcast", () => {
	test("stores nothing, queues nothing and counts connected users once", async ({
		app,
		tx,
	}) => {
		const { api, projectId } = await seedProject(app, tx);
		const other = await seedProject(app, tx);
		await subscribe(tx, projectId, "offline");
		await connect(tx, projectId, "u1");
		await connect(tx, projectId, "u1"); // second tab
		await connect(tx, projectId, "u2");
		await connect(tx, projectId, "gone", new Date(Date.now() - 3_600_000));
		await connect(tx, other.projectId, "x1");

		const res = await api.post("/v1/notifications/broadcast").send({ payload });

		expect(res.status).toBe(201);
		expect(res.body).toEqual({ recipients: 2 });
		expect((await api.get("/v1/notifications")).body.data).toEqual([]);
		expect(await queuedJobs(tx, projectId)).toEqual([]);
	});

	test("honors idempotency keys", async ({ app, tx }) => {
		const { api, projectId } = await seedProject(app, tx);
		await connect(tx, projectId, "u1");
		const send = () =>
			api
				.post("/v1/notifications/broadcast")
				.set("Idempotency-Key", "b1")
				.send({ payload });
		await send();
		await connect(tx, projectId, "u2");
		const replay = await send();
		expect(replay.headers["idempotent-replayed"]).toBe("true");
		expect(replay.body).toEqual({ recipients: 1 });
	});

	test("limits payload + metadata to 4 KB", async ({ app, tx }) => {
		const { api } = await seedProject(app, tx);
		const send = (chars: number) =>
			api.post("/v1/notifications/broadcast").send({
				payload: { a: "x".repeat(chars) },
				metadata: { b: "x".repeat(chars) },
			});
		expect((await send(2_040)).status).toBe(201); // 4096 bytes exactly
		expect((await send(2_041)).status).toBe(400);
	});
});

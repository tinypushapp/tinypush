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

const recipientsOf = async (
	api: Awaited<ReturnType<typeof seedProject>>["api"],
) =>
	(
		(await api.get("/v1/notifications?category=announcement&limit=100")).body
			.data as { userId: string }[]
	)
		.map((n) => n.userId)
		.sort();

describe("broadcast", () => {
	test("reaches past recipients, push subscribers and connected users once each", async ({
		app,
		tx,
	}) => {
		const { api, projectId } = await seedProject(app, tx);
		const other = await seedProject(app, tx);
		await api
			.post("/v1/notifications")
			.send({ userIds: ["u1", "u2"], payload });
		await subscribe(tx, projectId, "u2");
		await subscribe(tx, projectId, "u3");
		await connect(tx, projectId, "u4");
		await connect(tx, projectId, "gone", new Date(Date.now() - 3_600_000));
		await other.api
			.post("/v1/notifications")
			.send({ userIds: ["x1"], payload });

		const res = await api
			.post("/v1/notifications/broadcast")
			.send({ payload, category: "announcement" });

		expect(res.status).toBe(201);
		expect(res.body).toEqual({ recipients: 4 });
		expect(await recipientsOf(api)).toEqual(["u1", "u2", "u3", "u4"]);
	});

	test("users who appear later get nothing", async ({ app, tx }) => {
		const { api } = await seedProject(app, tx);
		await api.post("/v1/notifications").send({ userIds: ["u1"], payload });
		await api
			.post("/v1/notifications/broadcast")
			.send({ payload, category: "announcement" });
		await api.post("/v1/notifications").send({ userIds: ["late"], payload });

		expect(await recipientsOf(api)).toEqual(["u1"]);
	});

	test("an empty project sends nothing and queues nothing", async ({
		app,
		tx,
	}) => {
		const { api, projectId } = await seedProject(app, tx);
		const res = await api.post("/v1/notifications/broadcast").send({ payload });
		expect(res.body).toEqual({ recipients: 0 });
		expect(await queuedJobs(tx, projectId)).toHaveLength(0);
	});

	test("honors idempotency keys", async ({ app, tx }) => {
		const { api, projectId } = await seedProject(app, tx);
		await subscribe(tx, projectId, "u1");
		const send = () =>
			api
				.post("/v1/notifications/broadcast")
				.set("Idempotency-Key", "b1")
				.send({ payload });
		await send();
		const replay = await send();
		expect(replay.headers["idempotent-replayed"]).toBe("true");
		expect(replay.body).toEqual({ recipients: 1 });
		expect((await api.get("/v1/notifications")).body.data).toHaveLength(1);
	});

	test("queues no worker jobs, so nothing goes out as web push", async ({
		app,
		tx,
	}) => {
		const { api, projectId } = await seedProject(app, tx);
		await subscribe(tx, projectId, "u1");
		const res = await api.post("/v1/notifications/broadcast").send({ payload });
		expect(res.body).toEqual({ recipients: 1 });
		expect(await queuedJobs(tx, projectId)).toEqual([]);
	});
});

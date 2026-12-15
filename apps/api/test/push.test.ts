import { eq, sql } from "drizzle-orm";
import type { Express } from "express";
import type { JobHelpers, Task } from "graphile-worker";
import { beforeEach, describe, expect, vi } from "vitest";
import { config } from "../src/core/config.js";
import { type Db, dbContext, schema } from "../src/core/db/index.js";
import { decryptSecret } from "../src/core/secrets.js";
import { deliverNotifications } from "../src/worker/tasks/deliver-notifications.js";
import { sendWebPush } from "../src/worker/tasks/send-web-push.js";
import { test } from "./helpers/db.js";
import { authed, seedProject, signup } from "./helpers/fixtures.js";

const webPush = vi.hoisted(() => ({ sendNotification: vi.fn() }));
vi.mock("web-push", async (orig) => ({
	...(await orig<typeof import("web-push")>()),
	sendNotification: webPush.sendNotification,
}));
const { WebPushError } = await import("web-push");

beforeEach(() => {
	webPush.sendNotification.mockReset().mockResolvedValue({});
});

const { projects, pushSubscriptions } = schema;

const subscription = (n = 1) => ({
	endpoint: `https://push.example.com/send/${n}`,
	keys: { p256dh: `p256dh-${n}`, auth: `auth-${n}` },
});

async function tokenFor(
	app: Express,
	api: ReturnType<typeof authed>,
	userId: string,
) {
	const res = await api.post("/v1/end-user-tokens").send({ userId });
	return authed(app, `Bearer ${res.body.token}`);
}

async function inboxFor(app: Express, tx: Db, userId = "u1") {
	const { api, projectId } = await seedProject(app, tx);
	return { api, projectId, inbox: await tokenFor(app, api, userId) };
}

const subsOf = (tx: Db, projectId: string) =>
	tx
		.select()
		.from(pushSubscriptions)
		.where(eq(pushSubscriptions.projectId, projectId));

const keysOf = async (tx: Db, projectId: string) =>
	(
		await tx
			.select({
				publicKey: projects.vapidPublicKey,
				privateKey: projects.vapidPrivateKey,
			})
			.from(projects)
			.where(eq(projects.id, projectId))
	)[0];

/** Runs a task the way the worker would, but inside the test transaction. */
async function run(tx: Db, task: Task, payload: unknown) {
	const logger = { info: vi.fn(), warn: vi.fn() };
	await dbContext.run(tx, async () => {
		await task(payload, { logger } as unknown as JobHelpers);
	});
	return logger;
}

describe("project VAPID keys", () => {
	test("a new project gets a key pair, and the API never returns it", async ({
		app,
		tx,
	}) => {
		const { as } = await signup(app);
		const created = await as.post("/v1/projects").send({ name: "Web" });
		expect(created.status).toBe(201);

		const stored = await keysOf(tx, created.body.id);
		expect(stored?.publicKey).toMatch(/^[A-Za-z0-9_-]{87}$/);
		expect(stored?.privateKey).toMatch(/^v1\./);

		const listed = (await as.get("/v1/projects")).body.data;
		for (const p of [created.body, ...listed]) {
			expect(Object.keys(p)).not.toContain("vapidPrivateKey");
		}
	});

	test("are generated on first use for older projects, then stay the same", async ({
		app,
		tx,
	}) => {
		const { projectId, inbox } = await inboxFor(app, tx); // seeded without keys
		expect((await keysOf(tx, projectId))?.publicKey).toBeNull();

		const first = (await inbox.get("/v1/inbox/push/config")).body.publicKey;
		const second = (await inbox.get("/v1/inbox/push/config")).body.publicKey;
		expect(first).toMatch(/^[A-Za-z0-9_-]{87}$/); // 65-byte P-256 point, base64url
		expect(second).toBe(first);

		const stored = await keysOf(tx, projectId);
		expect(stored?.publicKey).toBe(first);
		expect(decryptSecret(stored?.privateKey ?? "")).toMatch(
			/^[A-Za-z0-9_-]{43}$/,
		);
	});

	test("differ between projects", async ({ app, tx }) => {
		const a = await inboxFor(app, tx);
		const b = await inboxFor(app, tx);
		const keyA = (await a.inbox.get("/v1/inbox/push/config")).body.publicKey;
		const keyB = (await b.inbox.get("/v1/inbox/push/config")).body.publicKey;
		expect(keyA).not.toBe(keyB);
	});
});

describe("push subscriptions", () => {
	test("subscribe stores the subscription; the same endpoint moves to a new user", async ({
		app,
		tx,
	}) => {
		const { api, projectId, inbox } = await inboxFor(app, tx, "u1");
		const res = await inbox
			.post("/v1/inbox/push/subscriptions")
			.send(subscription());
		expect(res.status).toBe(204);
		expect(await subsOf(tx, projectId)).toMatchObject([
			{ userId: "u1", endpoint: subscription().endpoint, p256dh: "p256dh-1" },
		]);

		const u2 = await tokenFor(app, api, "u2");
		await u2.post("/v1/inbox/push/subscriptions").send(subscription());
		expect(await subsOf(tx, projectId)).toMatchObject([{ userId: "u2" }]);
	});

	test("rejects a malformed subscription", async ({ app, tx }) => {
		const { inbox } = await inboxFor(app, tx);
		const res = await inbox
			.post("/v1/inbox/push/subscriptions")
			.send({ endpoint: "not a url", keys: {} });
		expect(res.status).toBe(400);
	});

	test("unsubscribe removes only the caller's own subscription", async ({
		app,
		tx,
	}) => {
		const { api, projectId, inbox } = await inboxFor(app, tx, "u1");
		await inbox.post("/v1/inbox/push/subscriptions").send(subscription());

		const u2 = await tokenFor(app, api, "u2");
		await u2
			.post("/v1/inbox/push/unsubscribe")
			.send({ endpoint: subscription().endpoint });
		expect(await subsOf(tx, projectId)).toHaveLength(1);

		const res = await inbox
			.post("/v1/inbox/push/unsubscribe")
			.send({ endpoint: subscription().endpoint });
		expect(res.status).toBe(204);
		expect(await subsOf(tx, projectId)).toHaveLength(0);
	});
});

// Not concurrent: the tests share the web-push mock.
describe("delivery", { concurrent: false }, () => {
	const queued = async (tx: Db, projectId: string) =>
		(
			(await tx.execute(
				sql`select t.identifier as task from graphile_worker._private_jobs j join graphile_worker._private_tasks t on t.id = j.task_id where j.payload->>'projectId' = ${projectId} order by j.id`,
			)) as unknown as { task: string }[]
		).map((j) => j.task);

	async function sent(app: Express, tx: Db, userIds = ["u1"]) {
		const { projectId, api, inbox } = await inboxFor(app, tx, "u1");
		const res = await api.post("/v1/notifications").send({
			userIds,
			payload: { title: "Hi", body: "there" },
			webPush: true,
		});
		const notificationIds: string[] = res.body.data.map(
			(n: { id: string }) => n.id,
		);
		return { projectId, inbox, notificationIds };
	}

	test("deliver_notifications enqueues send_web_push only when a recipient is subscribed", async ({
		app,
		tx,
	}) => {
		const none = await sent(app, tx);
		await run(tx, deliverNotifications, none);
		expect(await queued(tx, none.projectId)).toEqual(["deliver_notifications"]);

		const some = await sent(app, tx, ["u1", "u2"]);
		await some.inbox.post("/v1/inbox/push/subscriptions").send(subscription());
		await run(tx, deliverNotifications, some);
		expect(await queued(tx, some.projectId)).toEqual([
			"deliver_notifications",
			"send_web_push",
		]);
	});

	test("web push is opt-in per send", async ({ app, tx }) => {
		const { projectId, api, inbox } = await inboxFor(app, tx, "u1");
		await inbox.post("/v1/inbox/push/subscriptions").send(subscription());
		const queuedPayloads = async () =>
			(await tx.execute(
				sql`select j.payload from graphile_worker._private_jobs j join graphile_worker._private_tasks t on t.id = j.task_id where t.identifier = 'deliver_notifications' and j.payload->>'projectId' = ${projectId} order by j.id`,
			)) as unknown as { payload: unknown }[];

		await api
			.post("/v1/notifications")
			.send({ userIds: ["u1"], payload: { title: "Quiet" } });
		const [quiet] = await queuedPayloads();
		await run(tx, deliverNotifications, quiet?.payload);
		expect(await queued(tx, projectId)).not.toContain("send_web_push");

		await api
			.post("/v1/notifications")
			.send({ userIds: ["u1"], payload: { title: "Loud" }, webPush: true });
		const [, loud] = await queuedPayloads();
		await run(tx, deliverNotifications, loud?.payload);
		expect(await queued(tx, projectId)).toContain("send_web_push");
	});

	test("sends to each of the user's subscriptions, signed with the project's keys", async ({
		app,
		tx,
	}) => {
		const job = await sent(app, tx, ["u1", "u2"]);
		await job.inbox.post("/v1/inbox/push/subscriptions").send(subscription(1));
		await job.inbox.post("/v1/inbox/push/subscriptions").send(subscription(2));

		await run(tx, sendWebPush, job);

		expect(webPush.sendNotification).toHaveBeenCalledTimes(2);
		const [sub, body, opts] = webPush.sendNotification.mock.calls[0] ?? [];
		expect(sub).toEqual(subscription(1));
		expect(JSON.parse(body)).toEqual({
			title: "Hi",
			body: "there",
			data: { notificationId: job.notificationIds[0], category: null },
		});
		const stored = await keysOf(tx, job.projectId);
		expect(opts.vapidDetails).toEqual({
			subject: config.vapidSubject,
			publicKey: stored?.publicKey,
			privateKey: decryptSecret(stored?.privateKey ?? ""),
		});
	});

	test("deletes subscriptions the push service reports gone, and does not throw on other errors", async ({
		app,
		tx,
	}) => {
		const job = await sent(app, tx);
		await job.inbox.post("/v1/inbox/push/subscriptions").send(subscription(1));
		await job.inbox.post("/v1/inbox/push/subscriptions").send(subscription(2));
		webPush.sendNotification.mockImplementation(async (sub) => {
			if (sub.endpoint.endsWith("/1"))
				throw new WebPushError("gone", 410, {}, "", sub.endpoint);
			throw new Error("network down");
		});

		const logger = await run(tx, sendWebPush, job);

		expect((await subsOf(tx, job.projectId)).map((s) => s.endpoint)).toEqual([
			subscription(2).endpoint,
		]);
		expect(logger.warn).toHaveBeenCalledOnce();
	});
});

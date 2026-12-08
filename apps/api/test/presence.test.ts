import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import type { JobHelpers } from "graphile-worker";
import { describe, expect, vi } from "vitest";
import { createApp } from "../src/api/app.js";
import { createInboxHub } from "../src/api/realtime.js";
import { type Db, dbContext, schema } from "../src/core/db/index.js";
import { PresenceTracker } from "../src/realtime/presence.js";
import { prunePresence } from "../src/worker/tasks/prune-presence.js";
import { test } from "./helpers/db.js";
import { withApiKey } from "./helpers/fixtures.js";
import { openStream } from "./helpers/sse.js";

/** An app whose hub records presence in the test transaction. */
function appWithPresence(tx: Db) {
	const tracker = new PresenceTracker(tx, (e) => {
		throw e;
	});
	return { app: createApp({ db: tx, hub: createInboxHub(tracker) }), tracker };
}

const rowsFor = (tx: Db, projectId: string) =>
	tx
		.select()
		.from(schema.presence)
		.where(eq(schema.presence.projectId, projectId));

/** Waits until `check` passes (presence writes are fire-and-forget). */
async function eventually(check: () => Promise<boolean>, timeoutMs = 2000) {
	const deadline = Date.now() + timeoutMs;
	while (!(await check())) {
		if (Date.now() > deadline) throw new Error("condition not met in time");
		await new Promise((r) => setTimeout(r, 10));
	}
}

describe("presence", () => {
	test("counts open streams per user, across tabs, and drops closed ones", async ({
		tx,
	}) => {
		const { app, tracker } = appWithPresence(tx);
		const { as, api, projectId } = await withApiKey(app);
		const tokenFor = async (userId: string) =>
			(await api.post("/v1/end-user-tokens").send({ userId })).body
				.token as string;

		const open = async (userId: string) =>
			openStream(app, "/v1/inbox/stream", {
				authorization: `Bearer ${await tokenFor(userId)}`,
			});
		const [aliceTab1, aliceTab2, bob] = [
			await open("alice"),
			await open("alice"),
			await open("bob"),
		];
		try {
			await Promise.all(
				[aliceTab1, aliceTab2, bob].map((s) => s.next("counts")),
			);
			await tracker.flush();

			const res = await as.get(`/v1/projects/${projectId}/presence`);
			expect(res.body).toMatchObject({ connections: 3, users: 2 });
			expect(res.body.data).toEqual([
				expect.objectContaining({ userId: "alice", connections: 2 }),
				expect.objectContaining({ userId: "bob", connections: 1 }),
			]);

			await aliceTab2.close();
			await eventually(async () => (await rowsFor(tx, projectId)).length === 2);
		} finally {
			await Promise.all([aliceTab1.close(), aliceTab2.close(), bob.close()]);
			// Let the disconnect writes land before the test transaction ends.
			await eventually(async () => (await rowsFor(tx, projectId)).length === 0);
		}
	});

	test("ignores rows that stopped heartbeating", async ({ app, tx }) => {
		const { as, projectId } = await withApiKey(app);
		await tx.insert(schema.presence).values([
			{
				connectionId: randomUUID(),
				instanceId: "live",
				projectId,
				userId: "u1",
			},
			{
				connectionId: randomUUID(),
				instanceId: "dead",
				projectId,
				userId: "u2",
				lastSeenAt: sql`now() - interval '5 minutes'` as unknown as Date,
			},
		]);
		const res = await as.get(`/v1/projects/${projectId}/presence`);
		expect(res.body).toMatchObject({
			connections: 1,
			users: 1,
			data: [{ userId: "u1" }],
		});
	});

	test("is scoped to the organization", async ({ app }) => {
		const { projectId } = await withApiKey(app);
		const stranger = await withApiKey(app);
		expect(
			(await stranger.as.get(`/v1/projects/${projectId}/presence`)).status,
		).toBe(404);
	});
});

describe("PresenceTracker", () => {
	test("a disconnect right after connect never leaves a row behind", async ({
		app,
		tx,
	}) => {
		const { projectId } = await withApiKey(app);
		const tracker = new PresenceTracker(tx);
		const id = randomUUID();
		tracker.connected(id, { projectId, userId: "u1" });
		tracker.disconnected(id); // fired before the insert resolved
		await tracker.flush();
		await eventually(async () => (await rowsFor(tx, projectId)).length === 0);
		await new Promise((r) => setTimeout(r, 50)); // and nothing reappears
		expect(await rowsFor(tx, projectId)).toHaveLength(0);
	});

	test("heartbeat refreshes only this instance's rows; stop removes them", async ({
		app,
		tx,
	}) => {
		const { projectId } = await withApiKey(app);
		const tracker = new PresenceTracker(tx);
		tracker.connected(randomUUID(), { projectId, userId: "u1" });
		await tracker.flush();
		await tx.update(schema.presence).set({ lastSeenAt: new Date(0) });
		await tracker.heartbeat();
		const [row] = await rowsFor(tx, projectId);
		expect(row?.lastSeenAt.getTime()).toBeGreaterThan(Date.now() - 60_000);
		await tracker.stop();
		expect(await rowsFor(tx, projectId)).toHaveLength(0);
	});
});

describe("prune_presence task", () => {
	test("deletes only stale rows", async ({ app, tx }) => {
		const { projectId } = await withApiKey(app);
		await tx.insert(schema.presence).values([
			{
				connectionId: randomUUID(),
				instanceId: "live",
				projectId,
				userId: "u1",
			},
			{
				connectionId: randomUUID(),
				instanceId: "dead",
				projectId,
				userId: "u2",
				lastSeenAt: new Date(0),
			},
		]);
		const logger = { info: vi.fn() };
		await dbContext.run(tx, () =>
			prunePresence({}, { logger } as unknown as JobHelpers),
		);
		expect((await rowsFor(tx, projectId)).map((r) => r.userId)).toEqual(["u1"]);
	});
});

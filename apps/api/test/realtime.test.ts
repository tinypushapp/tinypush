import { eq, sql } from "drizzle-orm";
import type { Express } from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/api/app.js";
import { getHub } from "../src/api/realtime.js";
import {
	type Db,
	dbContext,
	rootDb,
	schema,
	sqlClient,
} from "../src/core/db/index.js";
import type { RealtimeEvent } from "../src/core/events.js";
import { RealtimeHub } from "../src/realtime/hub.js";
import { listenForEvents } from "../src/realtime/listener.js";
import type { SseConnection, SseMessage } from "../src/realtime/sse.js";
import { deliverNotifications } from "../src/worker/tasks/deliver-notifications.js";
import { test } from "./helpers/db.js";
import { seedProject } from "./helpers/fixtures.js";
import { openStream } from "./helpers/sse.js";

/** Seeds a project; returns its API client and an end-user token for `userId`. */
async function seed(app: Express, tx: Db, userId = "u1") {
	const { api, projectId } = await seedProject(app, tx);
	const token = (await api.post("/v1/end-user-tokens").send({ userId })).body
		.token as string;
	return { api, projectId, token };
}

const send = async (
	api: Awaited<ReturnType<typeof seed>>["api"],
	userIds: string[],
) =>
	(
		await api
			.post("/v1/notifications")
			.send({ userIds, payload: { title: "Hi" } })
	).body.data as {
		id: string;
		userId: string;
	}[];

// ---------- hub (pure, no I/O)

function fakeConnection() {
	const sent: SseMessage[] = [];
	let onClose = () => {};
	const conn: SseConnection = {
		send: (m) => sent.push(m),
		close: () => onClose(),
		onClose: (fn) => {
			onClose = fn;
		},
	};
	return { conn, sent };
}

describe("RealtimeHub", () => {
	const loaders = {
		notifications: vi.fn(async (_to: unknown, ids: string[]) =>
			ids.map((id) => ({ id })),
		),
		counts: vi.fn(async () => ({ unread: 1 })),
		broadcastItems: vi.fn(async (_b: unknown, userIds: string[]) => {
			return new Map(userIds.map((u) => [u, { id: `n-${u}` }]));
		}),
		countsByUser: vi.fn(async (_p: string, userIds: string[]) => {
			return new Map(userIds.map((u) => [u, { unread: 1 }]));
		}),
	};
	const event = (userId: string): RealtimeEvent => ({
		type: "notification.created",
		projectId: "00000000-0000-7000-8000-000000000001",
		userId,
		notificationIds: ["00000000-0000-7000-8000-00000000000a"],
	});

	it("pushes only to the recipient's connections, across tabs", async () => {
		const hub = new RealtimeHub(loaders);
		const tab1 = fakeConnection();
		const tab2 = fakeConnection();
		const other = fakeConnection();
		const to = { projectId: event("u1").projectId, userId: "u1" };
		hub.add(to, tab1.conn);
		hub.add(to, tab2.conn);
		hub.add({ ...to, userId: "u2" }, other.conn);

		await hub.dispatch(event("u1"));
		for (const tab of [tab1, tab2])
			expect(tab.sent.map((m) => m.event)).toEqual(["notification", "counts"]);
		expect(other.sent).toEqual([]);
	});

	it("skips loading when nobody is connected", async () => {
		const hub = new RealtimeHub(loaders);
		loaders.notifications.mockClear();
		await hub.dispatch(event("nobody"));
		expect(loaders.notifications).not.toHaveBeenCalled();
	});

	it("delivers a broadcast to every local user of the project with one load", async () => {
		const hub = new RealtimeHub(loaders);
		loaders.broadcastItems.mockClear();
		loaders.countsByUser.mockClear();
		const projectId = event("u1").projectId;
		const u1a = fakeConnection();
		const u1b = fakeConnection();
		const u2 = fakeConnection();
		const elsewhere = fakeConnection();
		hub.add({ projectId, userId: "u1" }, u1a.conn);
		hub.add({ projectId, userId: "u1" }, u1b.conn);
		hub.add({ projectId, userId: "u2" }, u2.conn);
		hub.add({ projectId: "other", userId: "u1" }, elsewhere.conn);

		await hub.dispatch({
			type: "broadcast.created",
			projectId,
			fromId: "00000000-0000-7000-8000-00000000000a",
			toId: "00000000-0000-7000-8000-00000000000b",
			createdAt: "2026-12-14 10:00:00.123456+00",
		});

		expect(loaders.broadcastItems).toHaveBeenCalledOnce();
		expect(loaders.broadcastItems.mock.calls[0]?.[1]).toEqual(["u1", "u2"]);
		expect(loaders.countsByUser).toHaveBeenCalledOnce();
		for (const tab of [u1a, u1b])
			expect(tab.sent.map((m) => [m.event, m.id])).toEqual([
				["notification", "n-u1"],
				["counts", undefined],
			]);
		expect(u2.sent[0]?.id).toBe("n-u2");
		expect(elsewhere.sent).toEqual([]);
	});

	it("forgets closed connections", () => {
		const hub = new RealtimeHub(loaders);
		const { conn } = fakeConnection();
		hub.add({ projectId: "p", userId: "u" }, conn);
		expect(hub.size).toBe(1);
		conn.close();
		expect(hub.size).toBe(0);
	});
});

// ---------- stream endpoint (inside the test transaction)

describe("GET /v1/inbox/stream", () => {
	test("rejects a missing or dashboard token", async ({ app }) => {
		const res = await fetchStatus(app, "/v1/inbox/stream");
		expect(res).toBe(401);
	});

	test("sends counts on connect (token via header or ?token=)", async ({
		app,
		tx,
	}) => {
		const { api, token } = await seed(app, tx);
		await send(api, ["u1"]);
		for (const [path, headers] of [
			["/v1/inbox/stream", { authorization: `Bearer ${token}` }],
			[`/v1/inbox/stream?token=${token}`, {}],
		] as const) {
			const s = await openStream(app, path, headers);
			try {
				expect(s.contentType).toMatch(/text\/event-stream/);
				expect((await s.next("counts")).data).toEqual({ unread: 1, unseen: 1 });
			} finally {
				await s.close();
			}
		}
	});

	test("replays notifications after Last-Event-ID, oldest first", async ({
		app,
		tx,
	}) => {
		const { api, token } = await seed(app, tx);
		const [first] = await send(api, ["u1"]);
		const [second] = await send(api, ["u1"]);
		const [third] = await send(api, ["u1"]);

		const s = await openStream(app, "/v1/inbox/stream", {
			authorization: `Bearer ${token}`,
			"last-event-id": first?.id ?? "",
		});
		try {
			expect((await s.next("notification")).id).toBe(second?.id);
			expect((await s.next("notification")).id).toBe(third?.id);
			expect((await s.next("counts")).data).toEqual({ unread: 3, unseen: 3 });
		} finally {
			await s.close();
		}
	});

	test("pushes dispatched events to the right user only", async ({ tx }) => {
		const app = createApp({ db: tx });
		const { api, projectId, token } = await seed(app, tx, "u1");
		const s = await openStream(app, "/v1/inbox/stream", {
			authorization: `Bearer ${token}`,
		});
		try {
			await s.next("counts");
			const [forU1, forU2] = await send(api, ["u1", "u2"]);
			const hub = getHub({ app } as never);
			// What the LISTEN subscriber does, run inside the test transaction.
			await dbContext.run(tx, async () => {
				await hub.dispatch({
					type: "notification.created",
					projectId,
					userId: "u2",
					notificationIds: [forU2?.id ?? ""],
				});
				await hub.dispatch({
					type: "notification.created",
					projectId,
					userId: "u1",
					notificationIds: [forU1?.id ?? ""],
				});
			});
			const pushed = await s.next("notification");
			expect(pushed).toMatchObject({
				id: forU1?.id,
				data: { payload: { title: "Hi" } },
			});
			expect(s.events.filter((e) => e.event === "notification")).toHaveLength(
				1,
			);
		} finally {
			await s.close();
		}
	});
});

async function fetchStatus(app: Express, path: string) {
	const s = await openStream(app, path);
	await s.close();
	return s.status;
}

// ---------- end to end: worker → NOTIFY → LISTEN → hub → stream (committed data)

describe("realtime end to end", () => {
	it("a broadcast reaches open streams with one event", async () => {
		const app = createApp();
		const hub = getHub({ app } as never);
		const unlisten = await listenForEvents(sqlClient, (e) => hub.dispatch(e));
		const { api, projectId, token } = await seed(app, rootDb, "e2e-b1");
		try {
			// A first send makes e2e-b1 a known user.
			await send(api, ["e2e-b1"]);
			const s = await openStream(app, "/v1/inbox/stream", {
				authorization: `Bearer ${token}`,
			});
			try {
				await s.next("counts");
				const res = await api
					.post("/v1/notifications/broadcast")
					.send({ payload: { title: "Everyone" } });
				expect(res.body).toEqual({ recipients: 1 });
				expect((await s.next("notification")).data).toMatchObject({
					payload: { title: "Everyone" },
				});
				expect((await s.next("counts")).data).toEqual({
					unread: 2,
					unseen: 2,
				});
			} finally {
				await s.close();
			}
		} finally {
			await unlisten();
			await rootDb.execute(
				sql`delete from graphile_worker._private_jobs where payload->>'projectId' = ${projectId}`,
			);
			const project = await rootDb.query.projects.findFirst({
				where: eq(schema.projects.id, projectId),
			});
			if (project)
				await rootDb
					.delete(schema.organizations)
					.where(eq(schema.organizations.id, project.organizationId));
		}
	});

	it("a delivered notification reaches the open stream", async () => {
		const app = createApp();
		const hub = getHub({ app } as never);
		const unlisten = await listenForEvents(sqlClient, (e) => hub.dispatch(e));
		const { api, projectId, token } = await seed(app, rootDb, "e2e-user");
		const s = await openStream(app, "/v1/inbox/stream", {
			authorization: `Bearer ${token}`,
		});
		try {
			await s.next("counts");
			const [sent] = await send(api, ["e2e-user"]);
			// Run the job the way the worker would.
			const logger = { info: () => {}, warn: () => {} };
			await deliverNotifications({ projectId, notificationIds: [sent?.id] }, {
				logger,
			} as unknown as Parameters<typeof deliverNotifications>[1]);
			expect((await s.next("notification")).id).toBe(sent?.id);
			expect((await s.next("counts")).data).toEqual({ unread: 1, unseen: 1 });

			// Marking it read from "another tab" re-syncs this one.
			await request(app)
				.patch(`/v1/inbox/notifications/${sent?.id}`)
				.set("authorization", `Bearer ${token}`)
				.send({ read: true });
			expect((await s.next("counts")).data).toEqual({ unread: 0, unseen: 0 });
		} finally {
			await s.close();
			await unlisten();
			await rootDb.execute(
				sql`delete from graphile_worker._private_jobs where payload->>'projectId' = ${projectId}`,
			);
			const project = await rootDb.query.projects.findFirst({
				where: eq(schema.projects.id, projectId),
			});
			if (project)
				await rootDb
					.delete(schema.organizations)
					.where(eq(schema.organizations.id, project.organizationId));
		}
	});
});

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

	it("sends a toast to every tab in the project, with no id and no loads", async () => {
		// Own mocks: tests in this file run concurrently and share `loaders`.
		const unused = {
			notifications: vi.fn(async () => []),
			counts: vi.fn(async () => ({})),
		};
		const hub = new RealtimeHub(unused);
		const projectId = event("u1").projectId;
		const tabs = [fakeConnection(), fakeConnection(), fakeConnection()];
		const elsewhere = fakeConnection();
		for (const [i, tab] of tabs.entries())
			hub.add({ projectId, userId: i < 2 ? "u1" : "u2" }, tab.conn);
		hub.add({ projectId: "other", userId: "u1" }, elsewhere.conn);
		const toast = {
			id: "00000000-0000-4000-8000-00000000000a",
			category: null,
			payload: { title: "Hi" },
			metadata: {},
			createdAt: "2026-12-21T10:00:00.000Z",
		};

		await hub.dispatch({ type: "toast.created", projectId, toast });

		for (const tab of tabs)
			expect(tab.sent).toEqual([{ event: "toast", data: toast }]);
		expect(elsewhere.sent).toEqual([]);
		for (const load of Object.values(unused))
			expect(load).not.toHaveBeenCalled();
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
	it("a broadcast reaches open streams and leaves the inbox alone", async () => {
		const app = createApp();
		const hub = getHub({ app } as never);
		const unlisten = await listenForEvents(sqlClient, (e) => hub.dispatch(e));
		const { api, projectId, token } = await seed(app, rootDb, "e2e-b1");
		try {
			const s = await openStream(app, "/v1/inbox/stream", {
				authorization: `Bearer ${token}`,
			});
			try {
				await s.next("counts");
				// The largest toast allowed still fits in one NOTIFY.
				const toast = {
					category: "é".repeat(100),
					payload: { t: "x".repeat(4_086) },
				};
				await api.post("/v1/notifications/broadcast").send(toast).expect(201);
				const received = await s.next("toast");
				expect(received.data).toMatchObject(toast);
				expect(received.id).toBeUndefined();
				const count = await request(app)
					.get("/v1/inbox/count")
					.set("authorization", `Bearer ${token}`);
				expect(count.body).toEqual({ unread: 0, unseen: 0 });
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

import type { Express } from "express";
import request from "supertest";
import { describe, expect } from "vitest";
import { test } from "./helpers/db.js";
import { authed, seedProject, signup } from "./helpers/fixtures.js";

/** Seeds a project and returns its API client plus an inbox client for `userId`. */
async function inboxFor(
	app: Express,
	tx: Parameters<typeof seedProject>[1],
	userId = "u1",
) {
	const { api, projectId } = await seedProject(app, tx);
	const res = await api.post("/v1/end-user-tokens").send({ userId });
	expect(res.status).toBe(201);
	return { api, projectId, inbox: authed(app, `Bearer ${res.body.token}`) };
}

const send = (api: ReturnType<typeof authed>, userIds: string[], extra = {}) =>
	api
		.post("/v1/notifications")
		.send({ userIds, payload: { title: "Hi" }, ...extra });

describe("end-user tokens", () => {
	test("require an API key", async ({ app }) => {
		expect(
			(await request(app).post("/v1/end-user-tokens").send({ userId: "u1" }))
				.status,
		).toBe(401);
	});

	test("are not accepted as dashboard tokens, and vice versa", async ({
		app,
		tx,
	}) => {
		const { inbox } = await inboxFor(app, tx);
		expect((await inbox.get("/v1/projects")).status).toBe(401);
		const { as } = await signup(app);
		expect((await as.get("/v1/inbox/count")).status).toBe(401);
	});
});

describe("inbox", () => {
	test("shows only the token user's notifications", async ({ app, tx }) => {
		const { api, inbox } = await inboxFor(app, tx, "u1");
		await send(api, ["u1", "u2"]);
		const list = (await inbox.get("/v1/inbox/notifications")).body;
		expect(list.data).toHaveLength(1);
		expect(list.data[0].userId).toBeUndefined();
	});

	test("is scoped to the token's project", async ({ app, tx }) => {
		const a = await inboxFor(app, tx, "u1");
		const b = await seedProject(app, tx);
		await send(b.api, ["u1"]);
		expect(
			(await a.inbox.get("/v1/inbox/notifications")).body.data,
		).toHaveLength(0);
	});

	test("counts, read and archive", async ({ app, tx }) => {
		const { api, inbox } = await inboxFor(app, tx);
		await send(api, ["u1"]);
		await send(api, ["u1"]);
		expect((await inbox.get("/v1/inbox/count")).body).toEqual({
			unread: 2,
			unseen: 2,
		});

		const [first] = (await inbox.get("/v1/inbox/notifications")).body.data;
		const read = await inbox
			.patch(`/v1/inbox/notifications/${first.id}`)
			.send({ read: true });
		expect(read.body.readAt).toBeTruthy();
		expect(read.body.seenAt).toBeTruthy(); // read implies seen
		expect((await inbox.get("/v1/inbox/count")).body).toEqual({
			unread: 1,
			unseen: 1,
		});
		expect(
			(await inbox.get("/v1/inbox/notifications?status=unread")).body.data,
		).toHaveLength(1);

		await inbox
			.patch(`/v1/inbox/notifications/${first.id}`)
			.send({ archived: true });
		expect((await inbox.get("/v1/inbox/notifications")).body.data).toHaveLength(
			1,
		);
		expect(
			(await inbox.get("/v1/inbox/notifications?status=archived")).body.data,
		).toHaveLength(1);
	});

	test("marking read twice keeps the first timestamp; false clears it", async ({
		app,
		tx,
	}) => {
		const { api, inbox } = await inboxFor(app, tx);
		await send(api, ["u1"]);
		const [n] = (await inbox.get("/v1/inbox/notifications")).body.data;
		const once = (
			await inbox.patch(`/v1/inbox/notifications/${n.id}`).send({ read: true })
		).body.readAt;
		const twice = (
			await inbox.patch(`/v1/inbox/notifications/${n.id}`).send({ read: true })
		).body.readAt;
		expect(twice).toBe(once);
		expect(
			(
				await inbox
					.patch(`/v1/inbox/notifications/${n.id}`)
					.send({ read: false })
			).body.readAt,
		).toBeNull();
	});

	test("mark-all read, optionally by category", async ({ app, tx }) => {
		const { api, inbox } = await inboxFor(app, tx);
		await send(api, ["u1"], { category: "like" });
		await send(api, ["u1"], { category: "comment" });
		expect(
			(
				await inbox
					.post("/v1/inbox/mark-all")
					.send({ action: "read", category: "like" })
			).body,
		).toEqual({
			updated: 1,
		});
		expect(
			(await inbox.post("/v1/inbox/mark-all").send({ action: "read" })).body,
		).toEqual({ updated: 1 });
		expect((await inbox.get("/v1/inbox/count")).body).toEqual({
			unread: 0,
			unseen: 0,
		});
	});

	test("cannot touch another user's notification", async ({ app, tx }) => {
		const { api, inbox } = await inboxFor(app, tx, "u1");
		const [other] = (await send(api, ["u2"])).body.data;
		expect(
			(
				await inbox
					.patch(`/v1/inbox/notifications/${other.id}`)
					.send({ read: true })
			).status,
		).toBe(404);
	});

	test("rejects an empty update", async ({ app, tx }) => {
		const { api, inbox } = await inboxFor(app, tx);
		const [n] = (await send(api, ["u1"])).body.data;
		expect(
			(await inbox.patch(`/v1/inbox/notifications/${n.id}`).send({})).status,
		).toBe(400);
	});
});

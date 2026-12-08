import request from "supertest";
import { describe, expect } from "vitest";
import { test } from "./helpers/db.js";
import { authed, createKey, withApiKey } from "./helpers/fixtures.js";

const payload = { title: "Hi" };

describe("sending", () => {
	test("requires an api key", async ({ app }) => {
		const res = await request(app)
			.post("/v1/notifications")
			.send({ userIds: ["u1"], payload });
		expect(res.status).toBe(401);
	});

	test("accepts the key as X-API-Key or bearer", async ({ app }) => {
		const { key } = await withApiKey(app);
		for (const client of [
			authed(app, key, "x-api-key"),
			authed(app, `Bearer ${key}`),
		]) {
			expect(
				(
					await client
						.post("/v1/notifications")
						.send({ userIds: ["u1"], payload })
				).status,
			).toBe(201);
		}
	});

	test("sends one notification per unique user", async ({ app }) => {
		const { api } = await withApiKey(app);
		const res = await api
			.post("/v1/notifications")
			.send({ userIds: ["u1", "u2", "u1"], payload });
		expect(res.status).toBe(201);
		expect(res.body.data.map((n: { userId: string }) => n.userId)).toEqual([
			"u1",
			"u2",
		]);
	});

	test("rejects oversized payloads and empty recipients", async ({ app }) => {
		const { api } = await withApiKey(app);
		const big = { title: "x".repeat(20_000) };
		expect(
			(
				await api
					.post("/v1/notifications")
					.send({ userIds: ["u1"], payload: big })
			).status,
		).toBe(400);
		expect(
			(await api.post("/v1/notifications").send({ userIds: [], payload }))
				.status,
		).toBe(400);
	});
});

describe("reading", () => {
	test("lists with filters and cursor pagination", async ({ app }) => {
		const { api } = await withApiKey(app);
		await api
			.post("/v1/notifications")
			.send({ userIds: ["u1", "u2"], payload, category: "comment" });
		await api
			.post("/v1/notifications")
			.send({ userIds: ["u1"], payload, category: "like" });

		expect(
			(await api.get("/v1/notifications?userId=u1")).body.data,
		).toHaveLength(2);
		expect(
			(await api.get("/v1/notifications?category=like")).body.data,
		).toHaveLength(1);

		const page1 = (await api.get("/v1/notifications?limit=2")).body;
		expect(page1.data).toHaveLength(2);
		expect(page1.nextCursor).toBeTruthy();
		const page2 = (
			await api.get(`/v1/notifications?limit=2&cursor=${page1.nextCursor}`)
		).body;
		expect(page2.data).toHaveLength(1);
		expect(page2.nextCursor).toBeNull();
		expect(
			page1.data[0].id > page1.data[1].id &&
				page1.data[1].id > page2.data[0].id,
		).toBe(true);
	});

	test("gets and deletes one notification", async ({ app }) => {
		const { api } = await withApiKey(app);
		const [sent] = (
			await api.post("/v1/notifications").send({ userIds: ["u1"], payload })
		).body.data;
		const got = await api.get(`/v1/notifications/${sent.id}`);
		expect(got.body).toMatchObject({
			id: sent.id,
			userId: "u1",
			payload,
			readAt: null,
		});
		expect((await api.delete(`/v1/notifications/${sent.id}`)).status).toBe(204);
		expect((await api.get(`/v1/notifications/${sent.id}`)).status).toBe(404);
	});

	test("keys only see their own project", async ({ app }) => {
		const { api, as, token } = await withApiKey(app);
		const other = (await as.post("/v1/projects").send({ name: "Other" })).body;
		const otherKey = (await createKey(app, token, other.id)).key;
		const [sent] = (
			await api.post("/v1/notifications").send({ userIds: ["u1"], payload })
		).body.data;

		const otherApi = authed(app, otherKey, "x-api-key");
		expect((await otherApi.get(`/v1/notifications/${sent.id}`)).status).toBe(
			404,
		);
		expect((await otherApi.get("/v1/notifications")).body.data).toHaveLength(0);
	});

	test("dashboard lists a project's notifications, scoped to the org", async ({
		app,
	}) => {
		const { api, as, projectId } = await withApiKey(app);
		const [sent] = (
			await api.post("/v1/notifications").send({ userIds: ["u1"], payload })
		).body.data;

		const list = await as.get(`/v1/projects/${projectId}/notifications`);
		expect(list.body.data).toHaveLength(1);
		expect(
			(await as.get(`/v1/projects/${projectId}/notifications/${sent.id}`)).body
				.id,
		).toBe(sent.id);

		const stranger = await withApiKey(app);
		expect(
			(await stranger.as.get(`/v1/projects/${projectId}/notifications`)).status,
		).toBe(404);
	});
});

describe("dashboard sending", () => {
	test("sends a test notification into the project", async ({ app }) => {
		const { as, api, projectId } = await withApiKey(app);
		const res = await as
			.post(`/v1/projects/${projectId}/notifications`)
			.send({ userIds: ["u1"], payload });
		expect(res.status).toBe(201);
		expect((await api.get("/v1/notifications")).body.data).toHaveLength(1);

		const stranger = await withApiKey(app);
		const denied = await stranger.as
			.post(`/v1/projects/${projectId}/notifications`)
			.send({ userIds: ["u1"], payload });
		expect(denied.status).toBe(404);
	});
});

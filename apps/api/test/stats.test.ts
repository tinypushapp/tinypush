import { eq } from "drizzle-orm";
import { describe, expect } from "vitest";
import { schema } from "../src/core/db/index.js";
import { test } from "./helpers/db.js";
import { withApiKey } from "./helpers/fixtures.js";

const { notifications } = schema;

describe("stats", () => {
	test("counts sent/seen/read/archived, daily and by category, with filters", async ({
		app,
		tx,
	}) => {
		const { api, as, projectId } = await withApiKey(app);
		const send = (userIds: string[], category?: string) =>
			api
				.post("/v1/notifications")
				.send({ userIds, category, payload: { title: "x" } });
		await send(["u1", "u2", "u3"], "comment");
		await send(["u1"], "like");

		// Simulate inbox activity (the end-user API isn't built yet).
		const now = new Date();
		await tx
			.update(notifications)
			.set({ seenAt: now, readAt: now })
			.where(eq(notifications.userId, "u1"));
		await tx
			.update(notifications)
			.set({ seenAt: now, archivedAt: now })
			.where(eq(notifications.userId, "u2"));
		// One old notification, outside the date filter below.
		await send(["u4"], "comment");
		await tx
			.update(notifications)
			.set({ createdAt: new Date("2020-01-01T12:00:00Z") })
			.where(eq(notifications.userId, "u4"));

		const all = (await as.get(`/v1/projects/${projectId}/stats`)).body;
		expect(all.totals).toEqual({ sent: 5, seen: 3, read: 2, archived: 1 });
		expect(all.daily[0]).toMatchObject({ date: "2020-01-01", sent: 1 });
		expect(all.categories[0]).toMatchObject({ category: "comment", sent: 4 });

		const from = new Date(Date.now() - 86_400_000).toISOString();
		const recent = (
			await as
				.get(`/v1/projects/${projectId}/stats`)
				.query({ from, category: "comment" })
		).body;
		expect(recent.totals).toEqual({ sent: 3, seen: 2, read: 1, archived: 1 });

		const tz = (
			await as
				.get(`/v1/projects/${projectId}/stats`)
				.query({ tz: "Pacific/Kiritimati" })
		).body;
		expect(tz.daily[0].date).toBe("2020-01-02"); // UTC+14
		// Chrome's name for Asia/Kolkata, which this Postgres may not know.
		const renamed = await as
			.get(`/v1/projects/${projectId}/stats`)
			.query({ tz: "Asia/Calcutta" });
		expect(renamed.status).toBe(200);
		expect(renamed.body.daily[0].date).toBe("2020-01-01");
		expect(
			(
				await as
					.get(`/v1/projects/${projectId}/stats`)
					.query({ tz: "Nope/Zone" })
			).status,
		).toBe(400);
	});

	test("is scoped to the organization", async ({ app }) => {
		const { projectId } = await withApiKey(app);
		const stranger = await withApiKey(app);
		expect(
			(await stranger.as.get(`/v1/projects/${projectId}/stats`)).status,
		).toBe(404);
		expect(
			(await stranger.as.get(`/v1/projects/${projectId}/users`)).status,
		).toBe(404);
	});
});

describe("users", () => {
	test("lists recipients with counts, search and pagination", async ({
		app,
		tx,
	}) => {
		const { api, as, projectId } = await withApiKey(app);
		await api
			.post("/v1/notifications")
			.send({ userIds: ["alice", "bob", "carol", "al_x"], payload: {} });
		await api
			.post("/v1/notifications")
			.send({ userIds: ["alice"], payload: {} });
		await tx
			.update(notifications)
			.set({ readAt: new Date() })
			.where(eq(notifications.userId, "bob"));

		const page1 = (
			await as.get(`/v1/projects/${projectId}/users`).query({ limit: 2 })
		).body;
		expect(page1.data.map((u: { userId: string }) => u.userId)).toEqual([
			"al_x",
			"alice",
		]);
		expect(page1.data[1]).toMatchObject({ sent: 2, unread: 2 });
		const page2 = (
			await as
				.get(`/v1/projects/${projectId}/users`)
				.query({ limit: 2, cursor: page1.nextCursor })
		).body;
		expect(page2.data).toMatchObject([
			{ userId: "bob", unread: 0 },
			{ userId: "carol", unread: 1 },
		]);
		expect(page2.nextCursor).toBeNull();

		// "_" is matched literally, not as a LIKE wildcard.
		const search = (
			await as.get(`/v1/projects/${projectId}/users`).query({ search: "al_" })
		).body;
		expect(search.data.map((u: { userId: string }) => u.userId)).toEqual([
			"al_x",
		]);
	});
});

import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { JobHelpers } from "graphile-worker";
import { afterAll, beforeAll, beforeEach, describe, expect, vi } from "vitest";
import { config } from "../src/core/config.js";
import { type Db, dbContext } from "../src/core/db/index.js";
import { announceSignup } from "../src/worker/tasks/announce-signup.js";
import { test } from "./helpers/db.js";
import { signup } from "./helpers/fixtures.js";

const HOOK = "https://discord.test/signups";
const fetchMock = vi.fn<typeof fetch>();
const original = config.discordWebhookUrl;
beforeAll(() => vi.stubGlobal("fetch", fetchMock));
beforeEach(() => {
	config.discordWebhookUrl = HOOK;
	fetchMock.mockReset();
	fetchMock.mockImplementation(async () => new Response(null, { status: 204 }));
});
afterAll(() => {
	config.discordWebhookUrl = original;
	vi.unstubAllGlobals();
});

const queued = async (tx: Db, userId: string) =>
	(await tx.execute(
		sql`select j.payload from graphile_worker._private_jobs j join graphile_worker._private_tasks t on t.id = j.task_id where t.identifier = 'announce_signup' and j.payload->>'userId' = ${userId}`,
	)) as unknown as { payload: { userId: string; via: string } }[];

const run = (tx: Db, payload: unknown) =>
	dbContext.run(tx, async () =>
		announceSignup(payload, {} as unknown as JobHelpers),
	);

describe("sign-up announcements", { concurrent: false }, () => {
	test("a new account is announced once, without personal data", async ({
		app,
		tx,
	}) => {
		const { user, email } = await signup(app);
		const jobs = await queued(tx, user.id);
		expect(jobs.map((j) => j.payload)).toEqual([
			{ userId: user.id, via: "email" },
		]);

		await run(tx, jobs[0]?.payload);
		expect(fetchMock).toHaveBeenCalledTimes(1);
		const [url, init] = fetchMock.mock.calls[0] ?? [];
		expect(url).toBe(HOOK);
		const body = String(init?.body);
		expect(body).toContain(user.id);
		expect(body).not.toContain(email);
		expect(body).not.toContain("Acme");
		expect(JSON.parse(body).allowed_mentions).toEqual({ parse: [] });
	});

	test("fails when Discord refuses, so the job is retried", async ({
		app,
		tx,
	}) => {
		const { user } = await signup(app);
		fetchMock.mockImplementation(
			async () => new Response(null, { status: 429 }),
		);
		await expect(run(tx, { userId: user.id, via: "google" })).rejects.toThrow(
			"discord answered 429",
		);
	});

	test("does nothing without a webhook or for a deleted account", async ({
		app,
		tx,
	}) => {
		await run(tx, { userId: randomUUID(), via: "email" });
		const { user } = await signup(app);
		config.discordWebhookUrl = undefined;
		await run(tx, { userId: user.id, via: "email" });
		const later = await signup(app);
		expect(await queued(tx, later.user.id)).toEqual([]);
		expect(fetchMock).not.toHaveBeenCalled();
	});
});

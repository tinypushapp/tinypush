import { eq, sql } from "drizzle-orm";
import type { Express } from "express";
import type { JobHelpers } from "graphile-worker";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, vi } from "vitest";
import { config } from "../src/core/config.js";
import { type Db, dbContext, schema } from "../src/core/db/index.js";
import { signPasswordResetToken } from "../src/core/password-reset.js";
import { signSignupToken } from "../src/core/signup-link.js";
import { sendSignupLink } from "../src/worker/tasks/send-signup-link.js";
import { test } from "./helpers/db.js";
import { authed, password, uniqueEmail } from "./helpers/fixtures.js";

const fetchMock = vi.fn<typeof fetch>();
beforeAll(() => {
	config.email = { resendApiKey: "re_test", from: "tinypush <no@test.dev>" };
	vi.stubGlobal("fetch", fetchMock);
});
beforeEach(() => {
	fetchMock.mockImplementation(async () => Response.json({ id: "email" }));
});
afterAll(() => {
	config.email = undefined;
	vi.unstubAllGlobals();
});

const name = "Ada <b>Lovelace</b>";
const post = (app: Express, path: string, body: object) =>
	request(app).post(`/v1/auth/${path}`).send(body);

const queued = async (tx: Db, email: string) =>
	(await tx.execute(
		sql`select j.payload from graphile_worker._private_jobs j join graphile_worker._private_tasks t on t.id = j.task_id where t.identifier = 'send_signup_link' and j.payload->>'email' = ${email}`,
	)) as unknown as { payload: { email: string; name: string } }[];

const runTask = (tx: Db, payload: unknown) =>
	dbContext.run(tx, async () =>
		sendSignupLink(payload, {} as unknown as JobHelpers),
	);

const sentTo = (email: string) =>
	fetchMock.mock.calls
		.map(([, init]) => JSON.parse(String(init?.body)))
		.filter((m) => m.to === email);

const complete = async (app: Express, email: string) =>
	post(app, "signup/complete", {
		token: await signSignupToken({ email, name }),
		password,
	});

describe("signup by email", () => {
	test("creates the account only once the emailed link is used", async ({
		app,
		tx,
	}) => {
		const email = uniqueEmail();
		const start = { name, email: email.toUpperCase() };
		expect((await post(app, "signup/start", start)).status).toBe(204);
		expect((await post(app, "signup/start", start)).status).toBe(204);
		const jobs = await queued(tx, email);
		expect(jobs).toHaveLength(1); // one a minute per address

		await runTask(tx, jobs[0]?.payload);
		const [mail] = sentTo(email);
		// A stranger's text must not go out from our domain.
		expect(JSON.stringify(mail)).not.toContain("Lovelace");
		expect(await tx.$count(schema.users, eq(schema.users.email, email))).toBe(
			0,
		);

		const link = new URL(mail.text.match(/https?:\S+/)[0]);
		expect(link.pathname).toBe("/set-password");
		const body = { token: link.hash.replace("#token=", ""), password };
		const res = await post(app, "signup/complete", body);
		expect(res.status).toBe(201);
		expect(res.body.user).toMatchObject({
			email,
			name,
			onboardingCompleted: false,
			termsAccepted: true,
		});
		const as = authed(app, `Bearer ${res.body.token}`);
		expect((await as.get("/v1/projects")).body.data).toMatchObject([
			{ name: "Default" },
		]);
		expect((await post(app, "login", { email, password })).status).toBe(200);

		const again = await post(app, "signup/complete", body);
		expect(again.status).toBe(409);
		expect(again.body.error).toBe("email_taken");
	});

	test("tells the owner, not the visitor, that an account exists", async ({
		app,
		tx,
	}) => {
		const email = uniqueEmail();
		await complete(app, email);
		const res = await post(app, "signup/start", { name, email });
		expect(res.status).toBe(204);
		await runTask(tx, { email, name });
		const [mail] = sentTo(email);
		expect(mail.subject).toBe("You already have a tinypush account");
		expect(mail.text).not.toContain("token=");
	});

	test("refuses tokens made for something else", async ({ app, tx }) => {
		const email = uniqueEmail();
		const { body } = await complete(app, email);
		const user = await tx.query.users.findFirst({
			where: eq(schema.users.email, email),
		});
		if (!user) throw new Error("no user");
		for (const token of [
			body.token,
			await signPasswordResetToken(user),
			"nope",
		]) {
			const res = await post(app, "signup/complete", { token, password });
			expect(res.status).toBe(400);
			expect(res.body.error).toBe("invalid_signup_token");
		}
		const signup = await signSignupToken({ email, name });
		const me = await authed(app, `Bearer ${signup}`).get("/v1/me");
		expect(me.status).toBe(401);
	});

	test("changing the password signs out other sessions, not this one", async ({
		app,
	}) => {
		const email = uniqueEmail();
		const { body } = await complete(app, email);
		const other = await post(app, "login", { email, password });
		const as = authed(app, `Bearer ${body.token}`);
		const res = await as
			.post("/v1/me/password")
			.send({ currentPassword: password, newPassword: "another-pass" });
		expect(res.status).toBe(200);
		for (const [token, status] of [
			[res.body.token, 200],
			[body.token, 401],
			[other.body.token, 401],
		]) {
			const me = await authed(app, `Bearer ${token}`).get("/v1/me");
			expect(me.status).toBe(status);
		}
	});
});

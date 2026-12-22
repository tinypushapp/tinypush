import { eq, sql } from "drizzle-orm";
import type { Express } from "express";
import type { JobHelpers } from "graphile-worker";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, vi } from "vitest";
import { signUserToken } from "../src/api/modules/auth/jwt.js";
import { config } from "../src/core/config.js";
import { type Db, dbContext, schema } from "../src/core/db/index.js";
import { signPasswordResetToken } from "../src/core/password-reset.js";
import { sendPasswordReset } from "../src/worker/tasks/send-password-reset.js";
import { test } from "./helpers/db.js";
import { password, signup, uniqueEmail } from "./helpers/fixtures.js";

const newPassword = "a-new-password";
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

const post = (app: Express, path: string, body: object) =>
	request(app).post(`/v1/auth/${path}`).send(body);

const login = (app: Express, email: string, pw: string) =>
	post(app, "login", { email, password: pw });

const queued = async (tx: Db, email: string) =>
	(await tx.execute(
		sql`select j.payload from graphile_worker._private_jobs j join graphile_worker._private_tasks t on t.id = j.task_id where t.identifier = 'send_password_reset' and j.payload->>'email' = ${email}`,
	)) as unknown as { payload: { email: string } }[];

const runTask = (tx: Db, email: string) =>
	dbContext.run(tx, async () =>
		sendPasswordReset({ email }, {
			logger: { info: vi.fn() },
		} as unknown as JobHelpers),
	);

/** Emails sent to one address (tests run concurrently and share the mock). */
const sentTo = (email: string) =>
	fetchMock.mock.calls
		.map(([url, init]) => ({
			url,
			headers: init?.headers as Record<string, string>,
			body: JSON.parse(String(init?.body)),
		}))
		.filter((e) => e.body.to === email);

const tokenFor = async (tx: Db, email: string) => {
	const user = await tx.query.users.findFirst({
		where: eq(schema.users.email, email),
	});
	if (!user) throw new Error("no such user");
	return signPasswordResetToken(user);
};

describe("password reset", () => {
	test("emails a link that sets a new password once", async ({ app, tx }) => {
		const { email, as } = await signup(app);
		const res = await post(app, "forgot-password", {
			email: email.toUpperCase(),
		});
		expect(res.status).toBe(204);
		expect(await queued(tx, email)).toHaveLength(1);

		await runTask(tx, email);
		const [sent] = sentTo(email);
		expect(sent?.url).toBe("https://api.resend.com/emails");
		expect(sent?.headers["user-agent"]).toBeTruthy();
		const link = new URL(sent?.body.text.match(/https?:\S+/)[0]);
		expect(link.pathname).toBe("/reset-password");
		expect(link.search).toBe("");
		const token = link.hash.replace("#token=", "");

		const reset = { token, newPassword };
		expect((await post(app, "reset-password", reset)).status).toBe(204);
		expect((await login(app, email, newPassword)).status).toBe(200);
		expect((await login(app, email, password)).status).toBe(401);
		// Whoever was signed in with the old password no longer is.
		expect((await as.get("/v1/me")).status).toBe(401);

		const again = await post(app, "reset-password", reset);
		expect(again.status).toBe(400);
		expect(again.body.error).toBe("invalid_reset_token");
	});

	test("answers the same for an unknown address and sends nothing", async ({
		app,
		tx,
	}) => {
		const email = uniqueEmail();
		const res = await post(app, "forgot-password", { email });
		expect(res.status).toBe(204);
		await runTask(tx, email);
		expect(sentTo(email)).toHaveLength(0);
	});

	test("queues one email a minute per address", async ({ app, tx }) => {
		const { email } = await signup(app);
		await post(app, "forgot-password", { email });
		const res = await post(app, "forgot-password", { email });
		expect(res.status).toBe(204);
		expect(await queued(tx, email)).toHaveLength(1);
	});

	test("gives a Google or GitHub account its first password", async ({
		app,
		tx,
	}) => {
		const { email } = await signup(app);
		await tx
			.update(schema.users)
			.set({ passwordHash: null })
			.where(eq(schema.users.email, email));
		const token = await tokenFor(tx, email);
		const res = await post(app, "reset-password", { token, newPassword });
		expect(res.status).toBe(204);
		expect((await login(app, email, newPassword)).status).toBe(200);
	});

	test("refuses sign-in tokens, altered tokens and short passwords", async ({
		app,
		tx,
	}) => {
		const { email, user } = await signup(app);
		const session = await signUserToken({
			sub: user.id,
			org: user.organizationId,
			sv: 0,
		});
		const token = await tokenFor(tx, email);
		for (const bad of [session, `${token}x`, "nope"]) {
			const res = await post(app, "reset-password", {
				token: bad,
				newPassword,
			});
			expect(res.body.error).toBe("invalid_reset_token");
		}
		const short = await post(app, "reset-password", {
			token,
			newPassword: "short",
		});
		expect(short.body.error).toBe("validation_error");
		// And a reset token is not a way to sign in.
		const me = await request(app)
			.get("/v1/me")
			.set("authorization", `Bearer ${token}`);
		expect(me.status).toBe(401);
	});

	test("fails the job when Resend refuses, so it is retried", async ({
		app,
		tx,
	}) => {
		const { email } = await signup(app);
		fetchMock.mockImplementation(async (_url, init) =>
			String(init?.body).includes(email)
				? new Response("nope", { status: 429 })
				: Response.json({ id: "email" }),
		);
		await expect(runTask(tx, email)).rejects.toThrow("resend answered 429");
	});
});

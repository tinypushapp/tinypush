import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, vi } from "vitest";
import { config } from "../src/core/config.js";
import { schema } from "../src/core/db/index.js";
import { test } from "./helpers/db.js";
import { authed, password, signup } from "./helpers/fixtures.js";

const jsonResponse = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});

const locationUrl = (res: request.Response) => {
	expect(res.headers.location).toBeTruthy();
	return new URL(res.headers.location ?? "");
};

describe("oauth", { concurrent: false }, () => {
	const originalGoogle = config.oauth.google;
	const originalGithub = config.oauth.github;

	beforeEach(() => {
		config.oauth.google = {
			clientId: "google-client-id",
			clientSecret: "google-client-secret",
		};
		config.oauth.github = {
			clientId: "github-client-id",
			clientSecret: "github-client-secret",
		};
	});

	afterEach(() => {
		config.oauth.google = originalGoogle;
		config.oauth.github = originalGithub;
		vi.restoreAllMocks();
	});

	test("returns 501 when provider is not configured", async ({ app }) => {
		config.oauth.google = undefined;
		const res = await request(app).get("/v1/auth/oauth/google");
		expect(res.status).toBe(501);
		expect(res.body.error).toBe("oauth_not_configured");
	});

	test("rejects disallowed redirect_uri", async ({ app }) => {
		const res = await request(app)
			.get("/v1/auth/oauth/google")
			.query({ redirect_uri: "https://evil.example/steal" });
		expect(res.status).toBe(400);
		expect(res.body.error).toBe("invalid_redirect_uri");
	});

	test("google OAuth creates user, org and default project on first login", async ({
		app,
	}) => {
		const email = `google-${randomUUID()}@example.com`;
		const start = await request(app)
			.get("/v1/auth/oauth/google")
			.query({ redirect_uri: "http://localhost:5173/auth/callback" });
		expect(start.status).toBe(302);

		const authUrl = locationUrl(start);
		expect(authUrl.origin).toBe("https://accounts.google.com");
		expect(authUrl.searchParams.get("client_id")).toBe("google-client-id");
		const state = authUrl.searchParams.get("state");
		expect(state).toBeTruthy();

		vi.spyOn(globalThis, "fetch")
			.mockResolvedValueOnce(jsonResponse({ access_token: "g-access-token" }))
			.mockResolvedValueOnce(
				jsonResponse({
					sub: `google-sub-${randomUUID()}`,
					email,
					email_verified: true,
					name: "Acme Google",
				}),
			);

		const cb = await request(app)
			.get("/v1/auth/oauth/google/callback")
			.query({ code: "auth-code-123", state });
		expect(cb.status).toBe(302);

		const redirect = locationUrl(cb);
		expect(redirect.origin).toBe("http://localhost:5173");
		expect(redirect.pathname).toBe("/auth/callback");
		const token = redirect.searchParams.get("token");
		expect(token).toBeTruthy();

		const me = await authed(app, `Bearer ${token}`).get("/v1/me");
		expect(me.status).toBe(200);
		expect(me.body.email).toBe(email);

		const projects = await authed(app, `Bearer ${token}`).get("/v1/projects");
		expect(projects.body.data).toMatchObject([{ name: "Default" }]);
	});

	test("github OAuth logs in existing user with matching verified primary email", async ({
		app,
		tx,
	}) => {
		const { email, user, as } = await signup(app);
		// An account from before addresses had to be proven.
		await tx
			.update(schema.users)
			.set({ emailVerifiedAt: null })
			.where(eq(schema.users.id, user.id));
		const start = await request(app).get("/v1/auth/oauth/github");
		expect(start.status).toBe(302);

		const authUrl = locationUrl(start);
		expect(authUrl.origin).toBe("https://github.com");
		const state = authUrl.searchParams.get("state");

		const githubId = Math.floor(Math.random() * 1_000_000_000);
		vi.spyOn(globalThis, "fetch")
			.mockResolvedValueOnce(jsonResponse({ access_token: "gh-access-token" }))
			.mockResolvedValueOnce(
				jsonResponse({
					id: githubId,
					login: "octocat",
					name: "Octo Cat",
					email: null,
				}),
			)
			.mockResolvedValueOnce(
				jsonResponse([
					{ email: "secondary@example.com", primary: false, verified: true },
					{ email: email.toUpperCase(), primary: true, verified: true },
				]),
			);

		const cb = await request(app)
			.get("/v1/auth/oauth/github/callback")
			.query({ code: "github-code", state });
		expect(cb.status).toBe(302);

		const token = locationUrl(cb).searchParams.get("token");
		const me = await authed(app, `Bearer ${token}`).get("/v1/me");
		expect(me.status).toBe(200);
		expect(me.body.id).toBe(user.id);
		expect(me.body.organizationId).toBe(user.organizationId);

		// Nobody had proven this address before, so whoever registered it is out.
		expect((await as.get("/v1/me")).status).toBe(401);
		const login = await request(app)
			.post("/v1/auth/login")
			.send({ email, password });
		expect(login.status).toBe(401);

		const linked = await tx.query.oauthAccounts.findFirst({
			where: eq(schema.oauthAccounts.providerAccountId, String(githubId)),
		});
		expect(linked?.userId).toBe(user.id);
		expect(linked?.provider).toBe("github");
	});

	test("signing in with Google keeps the password of a verified account", async ({
		app,
	}) => {
		const { email, as } = await signup(app);
		const start = await request(app).get("/v1/auth/oauth/google");
		const state = locationUrl(start).searchParams.get("state");
		vi.spyOn(globalThis, "fetch")
			.mockResolvedValueOnce(jsonResponse({ access_token: "g" }))
			.mockResolvedValueOnce(
				jsonResponse({ sub: randomUUID(), email, email_verified: true }),
			);
		const cb = await request(app)
			.get("/v1/auth/oauth/google/callback")
			.query({ code: "code", state });
		expect(locationUrl(cb).searchParams.get("token")).toBeTruthy();
		expect((await as.get("/v1/me")).status).toBe(200);
		const login = await request(app)
			.post("/v1/auth/login")
			.send({ email, password });
		expect(login.status).toBe(200);
	});

	test("redirects with error when provider returns access_denied or unverified email", async ({
		app,
	}) => {
		const start = await request(app).get("/v1/auth/oauth/github");
		const state = locationUrl(start).searchParams.get("state");

		const denied = await request(app)
			.get("/v1/auth/oauth/github/callback")
			.query({ error: "access_denied", state });
		expect(denied.status).toBe(302);
		expect(locationUrl(denied).searchParams.get("error")).toBe(
			"oauth_access_denied",
		);

		vi.spyOn(globalThis, "fetch")
			.mockResolvedValueOnce(jsonResponse({ access_token: "gh-access-token" }))
			.mockResolvedValueOnce(jsonResponse({ id: 42, login: "octocat" }))
			.mockResolvedValueOnce(
				jsonResponse([
					{ email: "unverified@example.com", primary: true, verified: false },
				]),
			);

		const unverified = await request(app)
			.get("/v1/auth/oauth/github/callback")
			.query({ code: "code-1", state });
		expect(unverified.status).toBe(302);
		expect(locationUrl(unverified).searchParams.get("error")).toBe(
			"oauth_email_unverified",
		);
	});

	test("rejects tampered or cross-provider state on callback", async ({
		app,
	}) => {
		const bad = await request(app)
			.get("/v1/auth/oauth/google/callback")
			.query({ code: "abc", state: "not-a-valid-jwt" });
		expect(bad.status).toBe(400);
		expect(bad.body.error).toBe("invalid_oauth_state");

		const start = await request(app).get("/v1/auth/oauth/google");
		const googleState = locationUrl(start).searchParams.get("state");
		const cross = await request(app)
			.get("/v1/auth/oauth/github/callback")
			.query({ code: "abc", state: googleState });
		expect(cross.status).toBe(400);
		expect(cross.body.error).toBe("invalid_oauth_state");
	});
});

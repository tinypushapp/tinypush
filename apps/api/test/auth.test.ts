import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import request from "supertest";
import { describe, expect } from "vitest";
import { schema } from "../src/core/db/index.js";
import { test } from "./helpers/db.js";
import { password, signup } from "./helpers/fixtures.js";

describe("auth", () => {
	test("signup lowercases email and creates org + default project", async ({
		app,
	}) => {
		const email = `Mixed-${randomUUID()}@Example.com`;
		const { user, as } = await signup(app, email);
		expect(user.email).toBe(email.toLowerCase());
		const projects = await as.get("/v1/projects");
		expect(projects.body.data).toMatchObject([
			{ name: "Default", organizationId: user.organizationId },
		]);
	});

	test("rejects duplicate email", async ({ app }) => {
		const { email } = await signup(app);
		const res = await request(app)
			.post("/v1/auth/signup")
			.send({ email, password, organizationName: "X" });
		expect(res.status).toBe(409);
	});

	test("isolates data between concurrent tests", async ({ app, tx }) => {
		await signup(app);
		// Name-scoped: the idempotency race test briefly commits its own ("Seed") org.
		expect(
			await tx.$count(
				schema.organizations,
				eq(schema.organizations.name, "Acme"),
			),
		).toBe(1);
	});

	test("logs in and rejects a bad password", async ({ app }) => {
		const { email } = await signup(app);
		expect(
			(await request(app).post("/v1/auth/login").send({ email, password }))
				.status,
		).toBe(200);
		const bad = await request(app)
			.post("/v1/auth/login")
			.send({ email, password: "wrongpass1" });
		expect(bad.status).toBe(401);
	});

	test("rejects invalid input", async ({ app }) => {
		expect(
			(await request(app).post("/v1/auth/signup").send({ email: "nope" }))
				.status,
		).toBe(400);
	});

	// The rest of the reset flow is in password-reset.test.ts, with email on.
	test("password reset says so when the server can't send email", async ({
		app,
	}) => {
		const res = await request(app)
			.post("/v1/auth/forgot-password")
			.send({ email: "anyone@example.com" });
		expect(res.status).toBe(503);
		expect(res.body.error).toBe("email_not_configured");
	});

	test("GET /v1/me returns the current user without the password hash", async ({
		app,
	}) => {
		const { as, user } = await signup(app);
		const res = await as.get("/v1/me");
		expect(res.status).toBe(200);
		expect(res.body).toEqual(user);
		expect((await request(app).get("/v1/me")).status).toBe(401);
	});

	test("signup works without organizationName and onboarding updates org + profile", async ({
		app,
	}) => {
		const email = `dev-${randomUUID()}@acme-corp.io`;
		const signupRes = await request(app)
			.post("/v1/auth/signup")
			.send({ email, password, acceptedTerms: true });
		expect(signupRes.status).toBe(201);
		expect(signupRes.body.user.termsAccepted).toBe(true);
		expect(signupRes.body.user.onboardingCompleted).toBe(false);

		const as = request(app);
		const token = `Bearer ${signupRes.body.token}`;
		const orgBefore = await as
			.get("/v1/organization")
			.set("authorization", token);
		expect(orgBefore.body.name).toBe("Acme Corp");

		const onboard = await as
			.post("/v1/me/onboarding")
			.set("authorization", token)
			.send({
				organizationName: "Acme Notifications",
				techStack: "node",
				useCase: "in_app_bell",
				projectStage: "prototyping",
			});
		expect(onboard.status).toBe(200);
		expect(onboard.body.onboardingCompleted).toBe(true);
		expect(onboard.body.onboardingProfile).toEqual({
			techStack: "node",
			useCase: "in_app_bell",
			projectStage: "prototyping",
		});

		const orgAfter = await as
			.get("/v1/organization")
			.set("authorization", token);
		expect(orgAfter.body.name).toBe("Acme Notifications");
	});

	test("signup records termsAccepted by default", async ({ app }) => {
		const email = `oauth-like-${randomUUID()}@example.com`;
		const signupRes = await request(app)
			.post("/v1/auth/signup")
			.send({ email, password });
		expect(signupRes.status).toBe(201);
		expect(signupRes.body.user.termsAccepted).toBe(true);

		const token = `Bearer ${signupRes.body.token}`;
		const ok = await request(app)
			.post("/v1/me/onboarding")
			.set("authorization", token)
			.send({ organizationName: "My Team" });
		expect(ok.status).toBe(200);
		expect(ok.body.termsAccepted).toBe(true);
		expect(ok.body.onboardingCompleted).toBe(true);
	});
});

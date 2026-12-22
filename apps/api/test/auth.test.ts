import { eq } from "drizzle-orm";
import request from "supertest";
import { describe, expect } from "vitest";
import { schema } from "../src/core/db/index.js";
import { test } from "./helpers/db.js";
import { password, signup } from "./helpers/fixtures.js";

describe("auth", () => {
	test("signup creates an organization with a default project", async ({
		app,
	}) => {
		const { user, as } = await signup(app);
		const projects = await as.get("/v1/projects");
		expect(projects.body.data).toMatchObject([
			{ name: "Default", organizationId: user.organizationId },
		]);
	});

	test("isolates data between concurrent tests", async ({ app, tx }) => {
		await signup(app);
		// Name-scoped: the idempotency race test briefly commits its own ("Seed") org.
		expect(
			await tx.$count(
				schema.organizations,
				eq(schema.organizations.name, "Acme's Workspace"),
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
		for (const body of [{ name: "A", email: "nope" }, { email: "a@b.co" }]) {
			const res = await request(app).post("/v1/auth/signup/start").send(body);
			expect(res.status).toBe(400);
		}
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

	test("onboarding updates the organization and profile", async ({ app }) => {
		const { user, as } = await signup(app);
		expect(user.termsAccepted).toBe(true);
		expect(user.onboardingCompleted).toBe(false);

		const onboard = await as.post("/v1/me/onboarding").send({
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

		const org = await as.get("/v1/organization");
		expect(org.body.name).toBe("Acme Notifications");
	});
});

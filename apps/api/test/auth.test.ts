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

	test("GET /v1/me returns the current user without the password hash", async ({
		app,
	}) => {
		const { as, user } = await signup(app);
		const res = await as.get("/v1/me");
		expect(res.status).toBe(200);
		expect(res.body).toEqual(user);
		expect((await request(app).get("/v1/me")).status).toBe(401);
	});
});

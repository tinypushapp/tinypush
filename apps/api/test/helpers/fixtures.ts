import { randomUUID } from "node:crypto";
import type { Express } from "express";
import request from "supertest";
import { expect } from "vitest";
import { generateApiKey } from "../../src/api/modules/auth/crypto.js";
import { type Db, schema } from "../../src/core/db/index.js";
import { signSignupToken } from "../../src/core/signup-link.js";

export const password = "password123";
export const uniqueEmail = () => `user-${randomUUID()}@example.com`;

/** Signs up a fresh org, as if from the emailed link. Returns its token, default project id, and an authed request helper. */
export async function signup(app: Express, email = uniqueEmail()) {
	const res = await request(app)
		.post("/v1/auth/signup/complete")
		.send({ token: await signSignupToken({ email, name: "Acme" }), password });
	expect(res.status).toBe(201);
	const token = res.body.token as string;
	const as = authed(app, `Bearer ${token}`);
	const projects = await as.get("/v1/projects");
	return {
		email,
		token,
		user: res.body.user,
		projectId: projects.body.data[0].id as string,
		as,
	};
}

export async function createKey(
	app: Express,
	token: string,
	projectId: string,
) {
	const res = await authed(app, `Bearer ${token}`)
		.post(`/v1/projects/${projectId}/api-keys`)
		.send({ name: "prod" });
	expect(res.status).toBe(201);
	return res.body as { id: string; key: string };
}

/** Signup + API key for the default project. */
export async function withApiKey(app: Express) {
	const account = await signup(app);
	const { key } = await createKey(app, account.token, account.projectId);
	return { ...account, key, api: authed(app, key, "x-api-key") };
}

export function authed(app: Express, value: string, header = "authorization") {
	const agent = request(app);
	return {
		get: (url: string) => agent.get(url).set(header, value),
		post: (url: string) => agent.post(url).set(header, value),
		patch: (url: string) => agent.patch(url).set(header, value),
		delete: (url: string) => agent.delete(url).set(header, value),
	};
}

/**
 * Fast path: inserts an org, project and API key straight into the test's
 * transaction (no HTTP signup, no password hashing). Use when a test only
 * needs to call API-key endpoints.
 */
export async function seedProject(app: Express, tx: Db) {
	const { organizations, projects, apiKeys } = schema;
	const [org] = await tx
		.insert(organizations)
		.values({ name: "Seed" })
		.returning();
	if (!org) throw new Error("seed failed");
	const [project] = await tx
		.insert(projects)
		.values({ organizationId: org.id, name: "Seed" })
		.returning();
	if (!project) throw new Error("seed failed");
	const { key, prefix, hash } = generateApiKey();
	await tx.insert(apiKeys).values({
		organizationId: org.id,
		projectId: project.id,
		name: "seed",
		prefix,
		keyHash: hash,
	});
	return { projectId: project.id, api: authed(app, key, "x-api-key") };
}

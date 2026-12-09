import { describe, expect } from "vitest";
import { test } from "./helpers/db.js";
import { authed, createKey, signup } from "./helpers/fixtures.js";

describe("organization", () => {
	test("reads and renames the organization", async ({ app }) => {
		const { as, user } = await signup(app);
		expect((await as.get("/v1/organization")).body).toMatchObject({
			id: user.organizationId,
			name: "Acme",
		});
		const res = await as.patch("/v1/organization").send({ name: "Renamed" });
		expect(res.body.name).toBe("Renamed");
	});
});

describe("projects", () => {
	test("create, get, rename, list and delete", async ({ app }) => {
		const { as } = await signup(app);
		const created = await as.post("/v1/projects").send({ name: "Web" });
		expect(created.status).toBe(201);
		const id = created.body.id;

		expect((await as.get(`/v1/projects/${id}`)).body.name).toBe("Web");
		expect(
			(await as.patch(`/v1/projects/${id}`).send({ name: "Web app" })).body
				.name,
		).toBe("Web app");
		expect((await as.get("/v1/projects")).body.data).toHaveLength(2);

		expect((await as.delete(`/v1/projects/${id}`)).status).toBe(204);
		expect((await as.get(`/v1/projects/${id}`)).status).toBe(404);
	});

	test("cannot see another organization's project", async ({ app }) => {
		const a = await signup(app);
		const b = await signup(app);
		expect((await b.as.get(`/v1/projects/${a.projectId}`)).status).toBe(404);
		expect(
			(await b.as.get(`/v1/projects/${a.projectId}/api-keys`)).status,
		).toBe(404);
		expect((await b.as.delete(`/v1/projects/${a.projectId}`)).status).toBe(404);
	});

	test("rejects a malformed project id", async ({ app }) => {
		const { as } = await signup(app);
		expect((await as.get("/v1/projects/not-a-uuid")).status).toBe(400);
	});
});

describe("api keys", () => {
	test("requires a user token", async ({ app }) => {
		const { projectId } = await signup(app);
		expect(
			(
				await authed(app, "Bearer nope").get(
					`/v1/projects/${projectId}/api-keys`,
				)
			).status,
		).toBe(401);
	});

	test("creates a key and lists it without the secret", async ({ app }) => {
		const { as, token, projectId } = await signup(app);
		const { key } = await createKey(app, token, projectId);
		expect(key).toMatch(/^tp_/);
		const list = await as.get(`/v1/projects/${projectId}/api-keys`);
		expect(list.body.data).toHaveLength(1);
		expect(list.body.data[0]).toMatchObject({ projectId });
		expect(list.body.data[0].key).toBeUndefined();
	});

	test("revoked key is rejected", async ({ app }) => {
		const { as, token, projectId } = await signup(app);
		const { id, key } = await createKey(app, token, projectId);
		expect(
			(await as.delete(`/v1/projects/${projectId}/api-keys/${id}`)).status,
		).toBe(204);
		expect(
			(await authed(app, key, "x-api-key").get("/v1/notifications")).status,
		).toBe(401);
	});

	test("deleting a project kills its keys", async ({ app }) => {
		const { as, token } = await signup(app);
		const project = (await as.post("/v1/projects").send({ name: "Temp" })).body;
		const { key } = await createKey(app, token, project.id);
		await as.delete(`/v1/projects/${project.id}`);
		expect(
			(await authed(app, key, "x-api-key").get("/v1/notifications")).status,
		).toBe(401);
	});
});

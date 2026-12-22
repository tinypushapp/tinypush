import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { describe, expect } from "vitest";
import { schema } from "../src/core/db/index.js";
import { logStore } from "../src/core/logs.js";
import { test } from "./helpers/db.js";
import { authed, createKey, signup } from "./helpers/fixtures.js";

describe("admin", () => {
	test("members get 403", async ({ app }) => {
		const { as } = await signup(app);
		expect((await as.get("/v1/admin/overview")).status).toBe(403);
		expect((await as.get("/v1/me")).body.isSuperAdmin).toBe(false);
	});

	test("super admins see and manage every organization", async ({
		app,
		tx,
	}) => {
		const admin = await signup(app);
		const other = await signup(app);
		await tx
			.update(schema.users)
			.set({ role: "admin" })
			.where(eq(schema.users.id, admin.user.id));

		expect((await admin.as.get("/v1/me")).body.isSuperAdmin).toBe(true);

		const overview = await admin.as.get("/v1/admin/overview");
		expect(overview.status).toBe(200);
		expect(overview.body.daily).toHaveLength(30);

		const orgs = await admin.as.get(
			`/v1/admin/organizations?search=${encodeURIComponent(other.email)}`,
		);
		expect(orgs.body.data).toHaveLength(1);
		expect(orgs.body.data[0]).toMatchObject({ users: 1, projects: 1 });

		const projects = await admin.as.get(
			`/v1/admin/projects?search=${other.projectId}`,
		);
		expect(projects.body.data[0].id).toBe(other.projectId);

		expect(
			(await admin.as.delete(`/v1/admin/projects/${other.projectId}`)).status,
		).toBe(204);
		expect((await other.as.get(`/v1/projects/${other.projectId}`)).status).toBe(
			404,
		);

		const users = await admin.as.get(
			`/v1/admin/users?search=${encodeURIComponent(other.email)}`,
		);
		expect(users.body.data[0].role).toBe("member");
		const promoted = await admin.as
			.patch(`/v1/admin/users/${other.user.id}`)
			.send({ role: "admin" });
		expect(promoted.body.isSuperAdmin).toBe(true);

		expect(
			(
				await admin.as
					.patch(`/v1/admin/users/${admin.user.id}`)
					.send({ role: "member" })
			).status,
		).toBe(400);

		const marker = randomUUID();
		await logStore.write([
			{
				source: "worker",
				instanceId: "test",
				level: "error",
				message: `boom-${marker}`,
				createdAt: new Date(),
			},
		]);
		const logs = await admin.as.get(
			`/v1/admin/logs?source=worker&level=warn&search=boom-${marker}`,
		);
		expect(logs.body.data).toHaveLength(1);
	});

	test("changes password", async ({ app }) => {
		const { as, email } = await signup(app);
		expect(
			(
				await as
					.post("/v1/me/password")
					.send({ currentPassword: "nope", newPassword: "newpassword1" })
			).status,
		).toBe(400);
		expect(
			(
				await as
					.post("/v1/me/password")
					.send({ currentPassword: "password123", newPassword: "newpassword1" })
			).status,
		).toBe(200);
		const { default: request } = await import("supertest");
		const login = await request(app)
			.post("/v1/auth/login")
			.send({ email, password: "newpassword1" });
		expect(login.status).toBe(200);
	});
});

describe("suspension", () => {
	test("blocks API keys and dashboard until reinstated", async ({
		app,
		tx,
	}) => {
		const admin = await signup(app);
		await tx
			.update(schema.users)
			.set({ role: "admin" })
			.where(eq(schema.users.id, admin.user.id));
		const target = await signup(app);
		const { key } = await createKey(app, target.token, target.projectId);
		const api = authed(app, key, "x-api-key");
		const send = () =>
			api
				.post("/v1/notifications")
				.send({ userIds: ["u1"], payload: { t: 1 } });
		expect((await send()).status).toBe(201);

		expect(
			(
				await admin.as
					.post(`/v1/admin/organizations/${admin.user.organizationId}/suspend`)
					.send({})
			).status,
		).toBe(400);

		const suspend = await admin.as
			.post(`/v1/admin/organizations/${target.user.organizationId}/suspend`)
			.send({ reason: "abuse" });
		expect(suspend.status).toBe(204);

		expect((await send()).status).toBe(403);
		expect((await target.as.get("/v1/projects")).status).toBe(403);
		const me = await target.as.get("/v1/me");
		expect(me.body.organizationSuspended).toBe(true);
		expect((await target.as.get("/v1/organization")).body.suspendedReason).toBe(
			"abuse",
		);

		const list = await admin.as.get(
			"/v1/admin/organizations?status=suspended&limit=100",
		);
		expect(
			list.body.data.some(
				(o: { id: string }) => o.id === target.user.organizationId,
			),
		).toBe(true);

		await admin.as
			.post(`/v1/admin/organizations/${target.user.organizationId}/unsuspend`)
			.send();
		expect((await send()).status).toBe(201);
		expect((await target.as.get("/v1/projects")).status).toBe(200);
	});
});

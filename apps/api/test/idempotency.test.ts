import { eq, sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { canonicalJson } from "../src/api/modules/notifications/idempotency.js";
import { type Db, schema } from "../src/core/db/index.js";
import { test } from "./helpers/db.js";
import { seedProject } from "./helpers/fixtures.js";

/** Counts one project's notifications (other tests may commit rows concurrently). */
const countFor = (tx: Db, projectId: string) =>
	tx.$count(
		schema.notifications,
		eq(schema.notifications.projectId, projectId),
	);

const body = { userIds: ["u1"], payload: { title: "Hi" } };

describe("canonicalJson", () => {
	it("ignores object key order and undefined values", () => {
		expect(canonicalJson({ b: 1, a: { d: 2, c: [3, { f: 4, e: 5 }] } })).toBe(
			canonicalJson({
				a: { c: [3, { e: 5, f: 4 }], d: 2 },
				b: 1,
				z: undefined,
			}),
		);
	});

	it("keeps array order", () => {
		expect(canonicalJson([1, 2])).not.toBe(canonicalJson([2, 1]));
	});
});

describe("idempotency keys", () => {
	test("replays the first response for the same key and body", async ({
		app,
		tx,
	}) => {
		const { api, projectId } = await seedProject(app, tx);
		const first = await api
			.post("/v1/notifications")
			.set("Idempotency-Key", "k1")
			.send(body);
		const again = await api
			.post("/v1/notifications")
			.set("Idempotency-Key", "k1")
			.send(body);

		expect(first.headers["idempotent-replayed"]).toBeUndefined();
		expect(again.status).toBe(201);
		expect(again.headers["idempotent-replayed"]).toBe("true");
		expect(again.body).toEqual(first.body);
		expect(await countFor(tx, projectId)).toBe(1);
	});

	test("treats a reordered but equal body as the same request", async ({
		app,
		tx,
	}) => {
		const { api } = await seedProject(app, tx);
		await api
			.post("/v1/notifications")
			.set("Idempotency-Key", "k1")
			.send({ payload: { b: 1, a: 2 }, userIds: ["u1"] });
		const again = await api
			.post("/v1/notifications")
			.set("Idempotency-Key", "k1")
			.send({ userIds: ["u1"], payload: { a: 2, b: 1 } });
		expect(again.headers["idempotent-replayed"]).toBe("true");
	});

	test("rejects the same key with a different body", async ({ app, tx }) => {
		const { api, projectId } = await seedProject(app, tx);
		await api.post("/v1/notifications").set("Idempotency-Key", "k1").send(body);
		const res = await api
			.post("/v1/notifications")
			.set("Idempotency-Key", "k1")
			.send({ ...body, userIds: ["u2"] });
		expect(res.status).toBe(422);
		expect(res.body.error).toBe("idempotency_key_reused");
		expect(await countFor(tx, projectId)).toBe(1);
	});

	test("different keys send separately", async ({ app, tx }) => {
		const { api, projectId } = await seedProject(app, tx);
		await api.post("/v1/notifications").set("Idempotency-Key", "k1").send(body);
		await api.post("/v1/notifications").set("Idempotency-Key", "k2").send(body);
		expect(await countFor(tx, projectId)).toBe(2);
	});

	test("no key means no deduplication", async ({ app, tx }) => {
		const { api, projectId } = await seedProject(app, tx);
		await api.post("/v1/notifications").send(body);
		await api.post("/v1/notifications").send(body);
		expect(await countFor(tx, projectId)).toBe(2);
	});

	test("keys are scoped to the project", async ({ app, tx }) => {
		const a = await seedProject(app, tx);
		const b = await seedProject(app, tx);
		const resA = await a.api
			.post("/v1/notifications")
			.set("Idempotency-Key", "shared")
			.send(body);
		const resB = await b.api
			.post("/v1/notifications")
			.set("Idempotency-Key", "shared")
			.send(body);
		expect(resB.headers["idempotent-replayed"]).toBeUndefined();
		expect(resB.body.data[0].id).not.toBe(resA.body.data[0].id);
	});

	test("an expired key starts a new request, even with a different body", async ({
		app,
		tx,
	}) => {
		const { api, projectId } = await seedProject(app, tx);
		await api.post("/v1/notifications").set("Idempotency-Key", "k1").send(body);
		await tx
			.update(schema.idempotencyKeys)
			.set({ createdAt: sql`now() - interval '25 hours'` });

		const res = await api
			.post("/v1/notifications")
			.set("Idempotency-Key", "k1")
			.send({ ...body, userIds: ["u2"] });
		expect(res.status).toBe(201);
		expect(res.headers["idempotent-replayed"]).toBeUndefined();
		expect(await countFor(tx, projectId)).toBe(2);

		// The key now belongs to the new request.
		const replay = await api
			.post("/v1/notifications")
			.set("Idempotency-Key", "k1")
			.send({ ...body, userIds: ["u2"] });
		expect(replay.headers["idempotent-replayed"]).toBe("true");
	});

	test("a failed send does not burn the key", async ({ app, tx }) => {
		const { api } = await seedProject(app, tx);
		const bad = await api
			.post("/v1/notifications")
			.set("Idempotency-Key", "k1")
			.send({ userIds: [] });
		expect(bad.status).toBe(400);
		const ok = await api
			.post("/v1/notifications")
			.set("Idempotency-Key", "k1")
			.send(body);
		expect(ok.status).toBe(201);
	});
});

// Runs outside the per-test transaction: two requests need separate connections
// to really race. Commits a throwaway org and deletes it afterwards.
describe("idempotency under concurrency", () => {
	it("two simultaneous requests with one key send once", async () => {
		const { createApp } = await import("../src/api/app.js");
		const { rootDb } = await import("../src/core/db/index.js");
		const app = createApp();
		const { api, projectId } = await seedProject(app, rootDb);
		try {
			const send = () =>
				api.post("/v1/notifications").set("Idempotency-Key", "race").send(body);
			const [a, b] = await Promise.all([send(), send()]);
			expect([a.status, b.status]).toEqual([201, 201]);
			expect(a.body).toEqual(b.body);
			expect(
				[
					a.headers["idempotent-replayed"],
					b.headers["idempotent-replayed"],
				].sort(),
			).toEqual(["true", undefined]);
			expect(
				await rootDb.$count(
					schema.notifications,
					eq(schema.notifications.projectId, projectId),
				),
			).toBe(1);
		} finally {
			await rootDb.execute(
				sql`delete from graphile_worker._private_jobs where payload->>'projectId' = ${projectId}`,
			);
			const project = await rootDb.query.projects.findFirst({
				where: eq(schema.projects.id, projectId),
			});
			if (project)
				await rootDb
					.delete(schema.organizations)
					.where(eq(schema.organizations.id, project.organizationId));
		}
	});
});

import { mkdtemp, readdir, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { FileLogStore } from "../src/core/log-store.js";

const MB = 1024 * 1024;
const limits = {
	maxFileBytes: 50 * MB,
	maxTotalBytes: 500 * MB,
	retentionDays: 7,
};
const entry = (
	message: string,
	level: "info" | "error" = "info",
	createdAt = new Date(),
) => ({ source: "api" as const, instanceId: "t", level, message, createdAt });

const tempStore = async (l = limits) => {
	const dir = await mkdtemp(join(tmpdir(), "tp-logs-"));
	return { dir, store: new FileLogStore(dir, l) };
};

describe("file log store", () => {
	test("writes, filters and pages", async () => {
		const { store } = await tempStore();
		await store.write([entry("a"), entry("b", "error"), entry("C-Mixed")]);

		const all = await store.query({ limit: 2 });
		expect(all.data.map((e) => e.message)).toEqual(["C-Mixed", "b"]);
		const older = await store.query({ limit: 2, before: all.nextCursor ?? 0 });
		expect(older.data.map((e) => e.message)).toEqual(["a"]);
		expect(
			(await store.query({ limit: 9, level: "error" })).data.map(
				(e) => e.message,
			),
		).toEqual(["b"]);
		expect(
			(await store.query({ limit: 9, search: "c-mix" })).data,
		).toHaveLength(1);
		expect((await store.query({ limit: 9, source: "worker" })).data).toEqual(
			[],
		);
	});

	test("since skips older entries", async () => {
		const { store } = await tempStore();
		const old = new Date(Date.now() - 3 * 86_400_000);
		await store.write([entry("old", "info", old), entry("new")]);
		const recent = await store.query({
			limit: 9,
			since: new Date(Date.now() - 3_600_000),
		});
		expect(recent.data.map((e) => e.message)).toEqual(["new"]);
	});

	test("rolls files over by size", async () => {
		const { dir, store } = await tempStore({ ...limits, maxFileBytes: 400 });
		for (let i = 0; i < 6; i++)
			await store.write([entry(`line ${i} ${"x".repeat(100)}`)]);
		const files = await readdir(dir);
		expect(files.length).toBeGreaterThan(1);
		for (const f of files)
			expect((await stat(join(dir, f))).size).toBeLessThanOrEqual(400);
		expect((await store.query({ limit: 50 })).data).toHaveLength(6);
	});

	test("prunes by age, then oldest-first past the size cap", async () => {
		const { dir, store } = await tempStore({
			maxFileBytes: 50 * MB,
			maxTotalBytes: 1_000,
			retentionDays: 7,
		});
		await writeFile(join(dir, "api-2000-01-01.jsonl"), "x"); // too old
		await writeFile(join(dir, "worker-2026-12-01.jsonl"), "x".repeat(900));
		await writeFile(join(dir, "worker-2026-12-02.jsonl"), "x".repeat(900));
		await store.write([entry("current")]);

		await store.prune();
		const left = (await readdir(dir)).sort();
		// The old file and the oldest worker file go; newest of each source stay.
		expect(left).not.toContain("api-2000-01-01.jsonl");
		expect(left).not.toContain("worker-2026-12-01.jsonl");
		expect(left).toContain("worker-2026-12-02.jsonl");
		expect(left.some((f) => f.startsWith("api-"))).toBe(true);
	});

	test("writeSync lands before exit", async () => {
		const { store } = await tempStore();
		store.writeSync([entry("fatal: boom", "error")]);
		expect((await store.query({ limit: 9 })).data[0]?.message).toBe(
			"fatal: boom",
		);
	});
});

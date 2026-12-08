import { TransactionRollbackError } from "drizzle-orm";
import type { Express } from "express";
import { afterAll, test as base } from "vitest";
import { createApp } from "../../src/api/app.js";
import { type Db, rootDb, sqlClient } from "../../src/core/db/index.js";

interface Fixtures {
	/** Transaction handle for this test; rolled back when the test ends. */
	tx: Db;
	/** App instance whose requests all run inside `tx`. */
	app: Express;
}

/**
 * `test` with a per-test transaction. Every test gets its own connection and
 * transaction, so tests can run concurrently without seeing each other's data.
 */
export const test = base.extend<Fixtures>({
	// biome-ignore lint/correctness/noEmptyPattern: vitest fixtures require object destructuring
	tx: async ({}, use) => {
		try {
			await rootDb.transaction(async (tx) => {
				await use(tx as unknown as Db);
				tx.rollback();
			});
		} catch (e) {
			if (!(e instanceof TransactionRollbackError)) throw e;
		}
	},
	app: async ({ tx }: { tx: Db }, use: (app: Express) => Promise<void>) => {
		await use(createApp({ db: tx }));
	},
});

afterAll(async () => {
	await sqlClient.end();
});

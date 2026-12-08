import { AsyncLocalStorage } from "node:async_hooks";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { config } from "../config.js";
import * as schema from "./schema.js";

export const sqlClient = postgres(config.databaseUrl, { max: 10 });
export const rootDb = drizzle(sqlClient, { schema, casing: "snake_case" });
export type Db = typeof rootDb;

/**
 * Request-scoped db handle. `createApp(handle)` runs every request inside
 * `dbContext.run(handle)`; tests pass a transaction so each test is isolated
 * and rolled back, even when tests run concurrently.
 */
export const dbContext = new AsyncLocalStorage<Db>();

export const db = new Proxy({} as Db, {
	get(_target, prop) {
		const active = dbContext.getStore() ?? rootDb;
		const value = Reflect.get(active, prop, active);
		return typeof value === "function" ? value.bind(active) : value;
	},
});

export { schema };

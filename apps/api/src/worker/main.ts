import { run } from "graphile-worker";
import { config } from "../core/config.js";
import { sqlClient } from "../core/db/index.js";
import { crontab, taskList } from "./tasks/index.js";

/**
 * Background worker: a separate process from the API, sharing only Postgres.
 * graphile-worker runs its own schema migrations on start and handles
 * SIGINT/SIGTERM by finishing in-flight jobs before exiting.
 *
 * A failed task is retried by the queue and never stops the worker. Anything
 * fatal (lost database, uncaught error) exits with code 1 so the supervisor
 * (supervise.ts) starts a fresh process.
 */
const die = (what: string) => (error: unknown) => {
	console.error(`worker: ${what}`, error);
	process.exit(1);
};
process.on("uncaughtException", die("uncaught exception"));
process.on("unhandledRejection", die("unhandled rejection"));

const runner = await run({
	connectionString: config.databaseUrl,
	concurrency: config.workerConcurrency,
	taskList,
	crontab,
}).catch(die("could not start"));

console.log(`worker started (concurrency ${config.workerConcurrency})`);
await runner.promise.catch(die("runner stopped"));
await sqlClient.end();

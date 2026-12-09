import { run } from "graphile-worker";
import { config } from "../core/config.js";
import { rootDb, sqlClient } from "../core/db/index.js";
import { InstanceHeartbeat } from "../core/instances.js";
import { crontab, taskList } from "./tasks/index.js";

/**
 * Background worker: a separate process from the API, sharing only Postgres.
 * graphile-worker runs its own schema migrations on start. On SIGINT/SIGTERM
 * the worker finishes in-flight jobs and removes its heartbeat row, then exits.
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
	// We shut down ourselves: graphile-worker's handler kills the process the
	// moment its pool stops, before the heartbeat row can be removed.
	noHandleSignals: true,
}).catch(die("could not start"));

// Tells the dashboard's System card this worker is alive.
const heartbeat = new InstanceHeartbeat(rootDb, "worker");
heartbeat.start();

/** Lets in-flight jobs finish (up to 10s), then the code below cleans up and exits. */
const SHUTDOWN_TIMEOUT_MS = 10_000;
for (const signal of ["SIGINT", "SIGTERM"] as const)
	process.once(signal, () => {
		console.log(`worker: ${signal}, finishing in-flight jobs`);
		setTimeout(() => {
			console.error("worker: shutdown timed out, exiting");
			process.exit(1);
		}, SHUTDOWN_TIMEOUT_MS).unref();
		void heartbeat.stop(); // first, so the dashboard sees it gone at once
		void runner.stop(`received ${signal}`);
	});

console.log(`worker started (concurrency ${config.workerConcurrency})`);
await runner.promise.catch(die("runner stopped"));
await heartbeat.stop();
await sqlClient.end();

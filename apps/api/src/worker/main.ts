import { run } from "graphile-worker";
import { alerts } from "../core/alerts.js";
import { config } from "../core/config.js";
import { rootDb, sqlClient } from "../core/db/index.js";
import { InstanceHeartbeat } from "../core/instances.js";
import { LogCapture } from "../core/logs.js";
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
const logs = new LogCapture("worker");
logs.start();

let isDying = false;
/**
 * Fatal: record it, write the log buffer to disk synchronously, give the
 * Discord alert up to 3s to send, then exit. Returns a promise that never
 * settles, so `.catch(die(...))` code paths stop where they are.
 */
const die =
	(what: string) =>
	(error: unknown): Promise<never> => {
		if (!isDying) {
			isDying = true;
			console.error(`worker: ${what}`, error);
			logs.flushSync();
			void alerts.drain().finally(() => process.exit(1));
		}
		return new Promise<never>(() => {});
	};
process.on("uncaughtException", (e) => void die("uncaught exception")(e));
process.on("unhandledRejection", (e) => void die("unhandled rejection")(e));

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
await logs.stop();
await sqlClient.end();

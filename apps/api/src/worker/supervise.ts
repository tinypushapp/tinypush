/**
 * Entry point that keeps the worker alive: `supervise.ts -- <command...>`.
 * Production: node dist/src/worker/supervise.js -- node dist/src/worker/main.js
 * (an orchestrator's restart policy, e.g. Docker or systemd, is the outer safety net).
 */
import { supervise } from "./supervisor.js";

const sep = process.argv.indexOf("--");
const command = sep >= 0 ? process.argv.slice(sep + 1) : [];
const { done, stop } = supervise(command);
for (const signal of ["SIGINT", "SIGTERM"] as const)
	process.on(signal, () => stop(signal));
process.exitCode = await done;

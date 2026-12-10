import { spawn } from "node:child_process";

export interface SuperviseOptions {
	/** First restart delay; doubles on each quick crash. */
	minDelayMs?: number;
	maxDelayMs?: number;
	/** A run at least this long counts as healthy and resets the delay. */
	healthyAfterMs?: number;
	/** Stop after this many restarts in a row (default: never). */
	maxRestarts?: number;
	log?: (line: string) => void;
}

/**
 * Runs `command` and restarts it whenever it exits on its own, with
 * exponential backoff so a crash loop doesn't hammer the database.
 * SIGINT/SIGTERM are forwarded and stop supervision; the promise resolves
 * with the child's last exit code.
 */
export function supervise(
	[command, ...args]: string[],
	{
		minDelayMs = 1000,
		maxDelayMs = 30_000,
		healthyAfterMs = 30_000,
		maxRestarts = Number.POSITIVE_INFINITY,
		log = (l) => console.error(l),
	}: SuperviseOptions = {},
): { done: Promise<number>; stop: (signal?: NodeJS.Signals) => void } {
	if (!command) throw new Error("supervise: no command given");
	let stopping = false;
	let child: ReturnType<typeof spawn> | undefined;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let resolveDone: (code: number) => void = () => {};
	const done = new Promise<number>((r) => {
		resolveDone = r;
	});

	let delay = minDelayMs;
	let restarts = 0;

	const start = () => {
		const startedAt = Date.now();
		child = spawn(command, args, {
			stdio: "inherit",
			shell: process.platform === "win32",
		});
		child.on("exit", (code, signal) => {
			const exitCode = code ?? (signal ? 1 : 0);
			if (stopping) return resolveDone(exitCode);
			if (Date.now() - startedAt >= healthyAfterMs) {
				delay = minDelayMs;
				restarts = 0;
			}
			if (restarts >= maxRestarts) {
				log(`supervisor: giving up after ${restarts} restart(s)`);
				return resolveDone(exitCode);
			}
			restarts++;
			log(
				`supervisor: worker exited (${signal ?? `code ${code}`}); restarting in ${delay}ms`,
			);
			timer = setTimeout(start, delay);
			delay = Math.min(delay * 2, maxDelayMs);
		});
	};

	const stop = (signal: NodeJS.Signals = "SIGTERM") => {
		stopping = true;
		clearTimeout(timer);
		if (child && child.exitCode === null && child.signalCode === null)
			child.kill(signal);
		else resolveDone(0);
	};

	start();
	return { done, stop };
}

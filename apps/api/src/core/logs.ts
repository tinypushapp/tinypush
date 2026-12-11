import { randomUUID } from "node:crypto";
import { format } from "node:util";
import { alerts } from "./alerts.js";
import { config } from "./config.js";
import { FileLogStore, type LogEntry } from "./log-store.js";

type Level = LogEntry["level"];
type Source = LogEntry["source"];

const FLUSH_MS = 2_000;
// Size caps are checked often: a log storm can fill a disk within the hour.
const PRUNE_MS = 10 * 60_000;
const MAX_BUFFER = 5_000;
const MAX_MESSAGE = 8_000;

/** Log files in LOG_DIR; the admin Logs page reads from it. */
export const logStore = new FileLogStore(config.logDir, {
	maxFileBytes: config.logMaxFileBytes,
	maxTotalBytes: config.logMaxTotalBytes,
	retentionDays: config.logRetentionDays,
});

/**
 * Mirrors console output into the log store, in batches, so super admins can
 * read API and worker logs from the dashboard, and sends error-level lines to
 * Discord (core/alerts.ts). Output still goes to
 * stdout/stderr as before. Writing is best-effort: a failed flush drops the
 * batch and reports on stderr, it never throws into the app.
 */
export class LogCapture {
	readonly instanceId = randomUUID();
	private buffer: Omit<LogEntry, "id">[] = [];
	private timers: ReturnType<typeof setInterval>[] = [];
	private readonly original = {
		debug: console.debug,
		log: console.log,
		info: console.info,
		warn: console.warn,
		error: console.error,
	};

	constructor(
		private readonly source: Source,
		private readonly store: FileLogStore = logStore,
	) {}

	start() {
		if (!config.logCapture && !alerts.enabled) return;
		const wrap =
			(method: keyof typeof this.original, level: Level) =>
			(...args: unknown[]) => {
				this.original[method].apply(console, args);
				this.push(level, format(...args));
			};
		console.debug = wrap("debug", "debug");
		console.log = wrap("log", "info");
		console.info = wrap("info", "info");
		console.warn = wrap("warn", "warn");
		console.error = wrap("error", "error");
		// Every process prunes: file stores are per host.
		const prune = () =>
			void this.store
				.prune()
				.catch((e) => this.original.error("logs: prune failed", e));
		if (!config.logCapture) return; // alerts only
		prune();
		this.timers = [
			setInterval(() => void this.flush(), FLUSH_MS),
			setInterval(prune, PRUNE_MS),
		];
		for (const t of this.timers) t.unref();
	}

	push(level: Level, message: string) {
		if (level === "error") alerts.notify(this.source, message);
		if (!config.logCapture) return;
		if (this.buffer.length >= MAX_BUFFER) this.buffer.shift();
		this.buffer.push({
			source: this.source,
			instanceId: this.instanceId,
			level,
			message: message.slice(0, MAX_MESSAGE),
			createdAt: new Date(),
		});
	}

	async flush() {
		if (!this.buffer.length) return;
		const batch = this.buffer;
		this.buffer = [];
		try {
			await this.store.write(batch);
		} catch (e) {
			this.original.error("logs: flush failed", e);
		}
	}

	/**
	 * For a process about to exit after a fatal error: writes what's buffered
	 * synchronously, so the crash itself is in the logs.
	 */
	flushSync() {
		if (!this.buffer.length) return;
		const batch = this.buffer;
		this.buffer = [];
		try {
			this.store.writeSync(batch);
		} catch (e) {
			this.original.error("logs: sync flush failed", e);
		}
	}

	async stop() {
		for (const t of this.timers) clearInterval(t);
		Object.assign(console, this.original);
		await this.flush();
	}
}

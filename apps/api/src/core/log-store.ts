import { appendFileSync, mkdirSync } from "node:fs";
import {
	appendFile,
	mkdir,
	readdir,
	readFile,
	stat,
	unlink,
} from "node:fs/promises";
import { join } from "node:path";

export const LOG_LEVELS = ["debug", "info", "warn", "error"] as const;

export interface LogEntry {
	id: number;
	source: "api" | "worker";
	instanceId: string;
	level: (typeof LOG_LEVELS)[number];
	message: string;
	createdAt: Date;
}

export interface LogQuery {
	source?: LogEntry["source"] | undefined;
	/** Minimum level. */
	level?: LogEntry["level"] | undefined;
	/** Case-insensitive substring of the message. */
	search?: string | undefined;
	/** Only entries at or after this time; also skips older files unread. */
	since?: Date | undefined;
	/** Only entries with id < before (older page). */
	before?: number | undefined;
	/** Only entries with id > after (live tail). */
	after?: number | undefined;
	limit: number;
}

export interface LogPage {
	data: LogEntry[];
	nextCursor: number | null;
}

export interface FileLimits {
	/** A day's file rolls over to a new part past this size. */
	maxFileBytes: number;
	/** Oldest files are deleted once the folder is bigger than this. */
	maxTotalBytes: number;
	retentionDays: number;
}

/** `api-2026-12-10.jsonl`, `api-2026-12-10.1.jsonl`, ... */
const FILE_RE = /^(api|worker)-(\d{4}-\d{2}-\d{2})(?:\.(\d+))?\.jsonl$/;

interface LogFile {
	name: string;
	source: string;
	day: string;
	part: number;
}

const parseName = (name: string): LogFile | undefined => {
	const m = FILE_RE.exec(name);
	return m
		? { name, source: m[1] ?? "", day: m[2] ?? "", part: Number(m[3] ?? 0) }
		: undefined;
};

/** Oldest first: by day, then part. */
const byAge = (a: LogFile, b: LogFile) =>
	a.day === b.day ? a.part - b.part : a.day < b.day ? -1 : 1;

/**
 * Logs as JSONL files in one folder, one series per day and source, rolled
 * over by size. Retention deletes whole files: past `retentionDays`, and
 * oldest-first while the folder exceeds `maxTotalBytes`. Files are per host;
 * with several hosts, ship stdout to a log service instead.
 */
export class FileLogStore {
	private lastId = 0;
	private ready = false;
	/** Current part and its size, per `${source}-${day}`, for rollover. */
	private readonly current = new Map<string, { part: number; bytes: number }>();

	constructor(
		private readonly dir: string,
		private readonly limits: FileLimits,
	) {}

	/** Time-ordered numeric ids (ms * 1000 + sequence): cursors for paging. */
	private nextId(at: Date) {
		this.lastId = Math.max(this.lastId + 1, at.getTime() * 1000);
		return this.lastId;
	}

	private async listFiles() {
		try {
			return (await readdir(this.dir)).flatMap((n) => parseName(n) ?? []);
		} catch {
			return [];
		}
	}

	/** Picks the file for a series, rolling to a new part when full. */
	private async target(source: string, day: string, adding: number) {
		const series = `${source}-${day}`;
		let cur = this.current.get(series);
		if (!cur) {
			// First write this run: continue the newest existing part.
			const parts = (await this.listFiles())
				.filter((f) => f.source === source && f.day === day)
				.sort(byAge);
			const last = parts.at(-1);
			const bytes = last
				? await stat(join(this.dir, last.name)).then(
						(s) => s.size,
						() => 0,
					)
				: 0;
			cur = { part: last?.part ?? 0, bytes };
			this.current.set(series, cur);
		}
		if (cur.bytes > 0 && cur.bytes + adding > this.limits.maxFileBytes) {
			cur.part++;
			cur.bytes = 0;
		}
		cur.bytes += adding;
		const suffix = cur.part ? `.${cur.part}` : "";
		return join(this.dir, `${series}${suffix}.jsonl`);
	}

	private serialize(entries: Omit<LogEntry, "id">[]) {
		const bySeries = new Map<
			string,
			{ source: string; day: string; text: string }
		>();
		for (const e of entries) {
			const day = e.createdAt.toISOString().slice(0, 10);
			const key = `${e.source}-${day}`;
			const line = `${JSON.stringify({ id: this.nextId(e.createdAt), ...e })}\n`;
			const group = bySeries.get(key) ?? { source: e.source, day, text: "" };
			group.text += line;
			bySeries.set(key, group);
		}
		return [...bySeries.values()];
	}

	async write(entries: Omit<LogEntry, "id">[]) {
		if (!entries.length) return;
		if (!this.ready) {
			await mkdir(this.dir, { recursive: true });
			this.ready = true;
		}
		for (const g of this.serialize(entries)) {
			const file = await this.target(
				g.source,
				g.day,
				Buffer.byteLength(g.text),
			);
			await appendFile(file, g.text);
		}
	}

	/**
	 * Blocking write for a process about to exit: no rollover bookkeeping, so
	 * the last lines (usually the crash itself) reach disk before exit.
	 */
	writeSync(entries: Omit<LogEntry, "id">[]) {
		if (!entries.length) return;
		mkdirSync(this.dir, { recursive: true });
		for (const g of this.serialize(entries)) {
			const cur = this.current.get(`${g.source}-${g.day}`);
			const suffix = cur?.part ? `.${cur.part}` : "";
			appendFileSync(
				join(this.dir, `${g.source}-${g.day}${suffix}.jsonl`),
				g.text,
			);
		}
	}

	async query(q: LogQuery): Promise<LogPage> {
		const levels = q.level
			? LOG_LEVELS.slice(LOG_LEVELS.indexOf(q.level))
			: undefined;
		const needle = q.search?.toLowerCase();
		const sinceMs = q.since?.getTime();
		const sinceDay = q.since?.toISOString().slice(0, 10);

		const byDay = new Map<string, LogFile[]>();
		for (const f of await this.listFiles()) {
			if (q.source && f.source !== q.source) continue;
			if (sinceDay && f.day < sinceDay) continue;
			byDay.set(f.day, [...(byDay.get(f.day) ?? []), f]);
		}

		const rows: LogEntry[] = [];
		// Newest day first; stop once a full page is found.
		for (const day of [...byDay.keys()].sort().reverse()) {
			const dayRows: LogEntry[] = [];
			for (const f of byDay.get(day) ?? []) {
				const text = await readFile(join(this.dir, f.name), "utf8").catch(
					() => "",
				);
				for (const line of text.split("\n")) {
					if (!line) continue;
					let e: LogEntry;
					try {
						e = JSON.parse(line);
					} catch {
						continue; // partial line from a crash
					}
					if (q.before !== undefined && e.id >= q.before) continue;
					if (q.after !== undefined && e.id <= q.after) continue;
					if (levels && !levels.includes(e.level)) continue;
					if (needle && !e.message.toLowerCase().includes(needle)) continue;
					const createdAt = new Date(e.createdAt);
					if (sinceMs !== undefined && createdAt.getTime() < sinceMs) continue;
					dayRows.push({ ...e, createdAt });
				}
			}
			rows.push(...dayRows.sort((a, b) => b.id - a.id));
			if (rows.length > q.limit) break;
		}
		const data = rows.slice(0, q.limit);
		return {
			data,
			nextCursor: rows.length > q.limit ? (data.at(-1)?.id ?? null) : null,
		};
	}

	/** Deletes files past retention, then oldest-first while over the size cap. */
	async prune() {
		const cutoff = new Date(Date.now() - this.limits.retentionDays * 86_400_000)
			.toISOString()
			.slice(0, 10);
		const files = (await this.listFiles()).sort(byAge);
		const sized = await Promise.all(
			files.map(async (f) => ({
				...f,
				bytes: await stat(join(this.dir, f.name)).then(
					(s) => s.size,
					() => 0,
				),
			})),
		);
		// Never delete the newest file of a source: it's being written.
		const newest = new Set<string>();
		for (const f of [...sized].reverse()) {
			if (![...newest].some((n) => n.startsWith(`${f.source}-`)))
				newest.add(f.name);
		}

		let total = sized.reduce((sum, f) => sum + f.bytes, 0);
		const doomed: string[] = [];
		for (const f of sized) {
			if (newest.has(f.name)) continue;
			if (f.day < cutoff || total > this.limits.maxTotalBytes) {
				doomed.push(f.name);
				total -= f.bytes;
			}
		}
		await Promise.all(
			doomed.map((n) => unlink(join(this.dir, n)).catch(() => {})),
		);
		return doomed.length;
	}
}

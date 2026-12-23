import { useState } from "react";
import {
	EmptyState,
	ErrorBanner,
	Skeleton,
} from "../../../components/shared/index.ts";
import { type LogRange, useLogs } from "../hooks/useAdmin.ts";
import type { LogsQuery } from "../services/admin.service.ts";
import { SearchBox } from "./SearchBox.tsx";

type Source = NonNullable<LogsQuery["source"]>;
type Level = NonNullable<LogsQuery["level"]>;

const SOURCES: { value: Source | undefined; label: string }[] = [
	{ value: undefined, label: "All" },
	{ value: "api", label: "API" },
	{ value: "worker", label: "Worker" },
];

const RANGES: { value: LogRange; label: string }[] = [
	{ value: "1h", label: "Last hour" },
	{ value: "24h", label: "Last 24 hours" },
	{ value: "7d", label: "Last 7 days" },
	{ value: "all", label: "All retained" },
];

/** Request ids appear as `id=<uuid>` on the first line of request logs. */
const requestIdOf = (message: string) =>
	/\bid=([0-9a-f-]{8,64})\b/i.exec(message.split("\n")[0] ?? "")?.[1];

const time = (v: string) =>
	new Date(v).toLocaleString(undefined, {
		month: "short",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
		hour12: false,
	});

export function AdminLogsPage() {
	const [source, setSource] = useState<Source | undefined>();
	const [level, setLevel] = useState<Level | undefined>();
	const [search, setSearch] = useState("");
	const [range, setRange] = useState<LogRange>("24h");
	const [isLive, setIsLive] = useState(true);
	// A search scans whole files; repeating it every few seconds isn't worth it.
	const isPolling = isLive && !search;
	const logs = useLogs(
		{ source, level, ...(search && { search }) },
		range,
		isPolling,
	);
	const rows = logs.data?.pages.flatMap((p) => p.data) ?? [];

	return (
		<>
			<div className="tp-admin-logbar">
				<fieldset className="tp-segmented" aria-label="Source">
					{SOURCES.map((s) => (
						<button
							key={s.label}
							type="button"
							className={source === s.value ? "is-active" : ""}
							onClick={() => setSource(s.value)}
						>
							{s.label}
						</button>
					))}
				</fieldset>
				<select
					className="tp-select tp-admin-level"
					aria-label="Minimum level"
					value={level ?? ""}
					onChange={(e) => setLevel((e.target.value || undefined) as Level)}
				>
					<option value="">All levels</option>
					<option value="info">Info and above</option>
					<option value="warn">Warnings and errors</option>
					<option value="error">Errors only</option>
				</select>
				<select
					className="tp-select tp-admin-level"
					aria-label="Time range"
					value={range}
					onChange={(e) => setRange(e.target.value as LogRange)}
				>
					{RANGES.map((r) => (
						<option key={r.value} value={r.value}>
							{r.label}
						</option>
					))}
				</select>
				<SearchBox
					key={search}
					placeholder="Search messages"
					value={search}
					onChange={setSearch}
				/>
				<label className="tp-admin-live">
					<input
						type="checkbox"
						checked={isLive}
						onChange={(e) => setIsLive(e.target.checked)}
					/>
					{isPolling && <span className="tp-live-dot" />}
					{isLive && search ? "Live (paused while searching)" : "Live"}
				</label>
			</div>

			<ErrorBanner error={logs.error} onRetry={() => void logs.refetch()} />

			{logs.isLoading ? (
				<div className="tp-admin-logs" aria-busy="true">
					<div className="tp-skel-stack tp-log-skel">
						{[82, 64, 91, 48, 73, 58, 86, 40].map((w) => (
							<Skeleton key={w} width={`${w}%`} height={12} />
						))}
					</div>
				</div>
			) : rows.length === 0 ? (
				<EmptyState
					title="No logs"
					description="API and worker output appears here within a few seconds. Requests are logged when they fail, are slow, or change data."
				/>
			) : (
				<div className="tp-admin-logs" role="log">
					{rows.map((r) => (
						<div key={r.id} className={`tp-log-row is-${r.level}`}>
							<span className="tp-log-time">{time(r.createdAt)}</span>
							<span className={`tp-log-src is-${r.source}`}>{r.source}</span>
							<span className="tp-log-level">{r.level}</span>
							<span className="tp-log-msg">
								{r.message}
								{requestIdOf(r.message) && (
									<button
										type="button"
										className="tp-log-rid"
										title="Show every log line for this request"
										onClick={() => setSearch(`id=${requestIdOf(r.message)}`)}
									>
										filter by request
									</button>
								)}
							</span>
						</div>
					))}
					{logs.hasNextPage && (
						<div className="tp-log-more">
							<button
								type="button"
								className="tp-btn tp-btn-sm"
								disabled={logs.isFetchingNextPage}
								onClick={() => void logs.fetchNextPage()}
							>
								{logs.isFetchingNextPage ? "Loading…" : "Load older logs"}
							</button>
						</div>
					)}
				</div>
			)}
		</>
	);
}

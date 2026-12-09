import type { GetSystemHealthResponse } from "@tinypush/sdk";
import { formatAgo, formatDuration, pluralize } from "../utils/formatters.ts";
import { StatusBadge } from "./StatusBadge.tsx";

interface SystemMetricsGridProps {
	health: GetSystemHealthResponse;
}

export function SystemMetricsGrid({ health }: SystemMetricsGridProps) {
	const isDbDown = health.database.status === "down";

	return (
		<div className="tp-sys-grid">
			<article className="tp-sys-card">
				<div className="tp-sys-card-top">
					<span className="tp-sys-card-label">API Server</span>
					<StatusBadge status={health.api.status} />
				</div>
				<div className="tp-sys-metric">
					{pluralize(health.api.instances, "instance")}
				</div>
				<p className="tp-sys-detail">
					HTTP endpoints and SSE stream gateway active.
				</p>
			</article>

			<article className="tp-sys-card">
				<div className="tp-sys-card-top">
					<span className="tp-sys-card-label">Database</span>
					<StatusBadge status={health.database.status} />
				</div>
				<div className="tp-sys-metric">
					{isDbDown ? "Offline" : `${health.database.latencyMs} ms`}
				</div>
				<p className="tp-sys-detail">
					{isDbDown ? (
						<span className="tp-sys-error-text">{health.database.error}</span>
					) : (
						"Postgres round-trip query latency."
					)}
				</p>
			</article>

			<article className="tp-sys-card">
				<div className="tp-sys-card-top">
					<span className="tp-sys-card-label">Background Worker</span>
					<StatusBadge status={isDbDown ? "unknown" : health.worker.status} />
				</div>
				<div className="tp-sys-metric">
					{isDbDown
						? "Unknown"
						: health.worker.status === "ok"
							? pluralize(health.worker.instances, "worker")
							: "Stopped"}
				</div>
				<p className="tp-sys-detail">
					{isDbDown ? (
						"Unavailable while database is down."
					) : health.worker.status === "ok" ? (
						`Last heartbeat ${formatAgo(health.worker.lastSeenAt)}.`
					) : (
						<>
							Last seen {formatAgo(health.worker.lastSeenAt)}. Start worker for
							live SSE pushes:
							<code className="tp-sys-cmd">
								npm run worker -w @tinypush/api
							</code>
						</>
					)}
				</p>
			</article>

			<article className="tp-sys-card">
				<div className="tp-sys-card-top">
					<span className="tp-sys-card-label">Job Queue</span>
					<StatusBadge status={isDbDown ? "unknown" : health.queue.status} />
				</div>
				<div className="tp-sys-metric">
					{isDbDown ? "Unknown" : `${health.queue.queued} queued`}
				</div>
				{!isDbDown && (
					<div className="tp-sys-queue-stats">
						<span>{health.queue.running} running</span>
						<span>{health.queue.retrying} retrying</span>
						<span className={health.queue.failed > 0 ? "is-fail" : undefined}>
							{health.queue.failed} failed
						</span>
						{health.queue.oldestQueuedSeconds !== null && (
							<span
								className={
									health.queue.status === "warn" ? "is-fail" : undefined
								}
							>
								oldest {formatDuration(health.queue.oldestQueuedSeconds)}
							</span>
						)}
					</div>
				)}
			</article>
		</div>
	);
}

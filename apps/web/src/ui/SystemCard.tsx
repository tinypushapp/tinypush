import type { GetSystemHealthResponse } from "@tinypush/sdk";
import type { ReactNode } from "react";
import { errorMessage } from "../api.ts";

type Status = GetSystemHealthResponse["status"] | "unknown";

const ago = (iso: string | null) => {
	if (!iso) return "never";
	const s = Math.max(
		0,
		Math.round((Date.now() - new Date(iso).getTime()) / 1000),
	);
	if (s < 60) return `${s}s ago`;
	if (s < 3600) return `${Math.floor(s / 60)}m ago`;
	if (s < 86_400)
		return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m ago`;
	return `${Math.floor(s / 86_400)}d ago`;
};
const duration = (s: number) =>
	s < 60
		? `${s}s`
		: s < 3600
			? `${Math.floor(s / 60)}m ${s % 60}s`
			: `${Math.floor(s / 3600)}h`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

const label: Record<Status, string> = {
	ok: "Healthy",
	warn: "Needs a look",
	down: "Down",
	unknown: "Unknown",
};

export function StatusDot({ status }: { status: Status }) {
	return (
		<span
			className={`status-dot ${status}`}
			role="img"
			aria-label={label[status]}
			title={label[status]}
		/>
	);
}

function Row({
	status,
	name,
	children,
}: {
	status: Status;
	name: string;
	children: ReactNode;
}) {
	return (
		<li className="health-row">
			<StatusDot status={status} />
			<strong>{name}</strong>
			<div className="health-detail">{children}</div>
		</li>
	);
}

/** The dashboard's System card: is everything a notification passes through working? */
export function SystemCard({
	health,
	error,
}: {
	health: GetSystemHealthResponse | undefined;
	error: unknown;
}) {
	const status: Status = error ? "down" : (health?.status ?? "unknown");
	const dbDown = health?.database.status === "down";
	return (
		<section className="card stack">
			<div className="row between tight">
				<h3>
					<StatusDot status={status} /> System · {label[status]}
				</h3>
				<span className="muted small">
					{health ? `checked ${ago(health.checkedAt)} · ` : ""}updates every 10s
				</span>
			</div>

			{error ? (
				<p className="error">
					Can't reach the API: {errorMessage(error)}. Is it running?
				</p>
			) : !health ? (
				<p className="muted">Checking…</p>
			) : (
				<ul className="health-list">
					<Row status={health.api.status} name="API">
						{plural(health.api.instances, "instance")} running
					</Row>
					<Row status={health.database.status} name="Database">
						{dbDown ? (
							<span className="error">{health.database.error}</span>
						) : (
							`${health.database.latencyMs} ms round trip`
						)}
					</Row>
					<Row status={dbDown ? "unknown" : health.worker.status} name="Worker">
						{dbDown ? (
							<span className="muted">Unknown while the database is down.</span>
						) : health.worker.status === "ok" ? (
							<>
								{plural(health.worker.instances, "worker")} running · last
								heartbeat {ago(health.worker.lastSeenAt)}
							</>
						) : (
							<>
								<span>
									No worker is running (last seen{" "}
									{ago(health.worker.lastSeenAt)}). New notifications are saved
									but not delivered live; queued jobs run when a worker starts.
								</span>
								<code>npm run worker -w @tinypush/api</code>
							</>
						)}
					</Row>
					<Row
						status={dbDown ? "unknown" : health.queue.status}
						name="Job queue"
					>
						{dbDown ? (
							<span className="muted">Unknown while the database is down.</span>
						) : (
							<>
								<span>
									{health.queue.queued} queued · {health.queue.running} running
									· {health.queue.retrying} retrying ·{" "}
									<span className={health.queue.failed ? "error" : undefined}>
										{health.queue.failed} failed
									</span>
								</span>
								{health.queue.oldestQueuedSeconds !== null && (
									<span
										className={
											health.queue.status === "warn" ? "error" : "muted"
										}
									>
										Oldest job has waited{" "}
										{duration(health.queue.oldestQueuedSeconds)}
									</span>
								)}
							</>
						)}
					</Row>
				</ul>
			)}
		</section>
	);
}

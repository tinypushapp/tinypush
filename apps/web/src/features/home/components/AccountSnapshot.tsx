import type { GetSystemHealthResponse } from "@tinypush/sdk";
import { Link } from "react-router";
import { StatusDot } from "../../system/index.ts";

interface AccountSnapshotProps {
	projectCount: number;
	health: GetSystemHealthResponse | undefined;
	healthError: unknown;
}

export function AccountSnapshot({
	projectCount,
	health,
	healthError,
}: AccountSnapshotProps) {
	const workerStatus = healthError
		? "down"
		: (health?.worker.status ?? "unknown");

	return (
		<aside className="tp-home-snapshot">
			<h2 className="tp-home-section-title">Workspace snapshot</h2>
			<div className="tp-snapshot-card">
				<div className="tp-snapshot-row">
					<div>
						<div className="tp-snapshot-label">Projects</div>
						<div className="tp-snapshot-sub">Active environments</div>
					</div>
					<div className="tp-snapshot-val">{projectCount}</div>
				</div>

				<div className="tp-snapshot-row">
					<div>
						<div className="tp-snapshot-label">Worker</div>
						<div className="tp-snapshot-sub">Live SSE delivery</div>
					</div>
					<Link to="/system" className="tp-snapshot-status">
						<StatusDot status={workerStatus} />
						<span>
							{workerStatus === "ok"
								? "Running"
								: workerStatus === "down"
									? "Stopped"
									: "Checking"}
						</span>
					</Link>
				</div>

				<div className="tp-snapshot-row">
					<div>
						<div className="tp-snapshot-label">Database</div>
						<div className="tp-snapshot-sub">Round-trip latency</div>
					</div>
					<div className="tp-snapshot-val is-mono">
						{health?.database.status === "ok"
							? `${health.database.latencyMs} ms`
							: "—"}
					</div>
				</div>
				<div className="tp-snapshot-row">
					<div>
						<div className="tp-snapshot-label">Edition</div>
						<div className="tp-snapshot-sub">Open-source deployment</div>
					</div>
					<span className="tp-snapshot-tier">Self-Hosted</span>
				</div>
			</div>
		</aside>
	);
}

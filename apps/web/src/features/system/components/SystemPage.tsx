import { errorMessage } from "../../../api.ts";
import { useSystemHealth } from "../hooks/useSystemHealth.ts";
import type { HealthStatus } from "../utils/formatters.ts";
import { PipelineDiagram } from "./PipelineDiagram.tsx";
import { SystemHeader } from "./SystemHeader.tsx";
import { SystemMetricsGrid } from "./SystemMetricsGrid.tsx";
import "../system.css";

export function SystemPage() {
	const health = useSystemHealth();
	const overallStatus: HealthStatus = health.error
		? "down"
		: (health.data?.status ?? "unknown");

	return (
		<div className="tp-sys-page">
			<SystemHeader
				status={overallStatus}
				checkedAt={health.data?.checkedAt}
				isFetching={health.isFetching}
				onRefresh={() => void health.refetch()}
			/>

			{health.error ? (
				<div className="tp-sys-error-box" role="alert">
					<div>
						<strong>Unable to reach the API</strong>
						<p>
							{errorMessage(health.error)}. Check that the API server is
							running.
						</p>
					</div>
					<button
						type="button"
						className="tp-sys-retry"
						onClick={() => void health.refetch()}
					>
						Retry
					</button>
				</div>
			) : health.isLoading || !health.data ? (
				<div className="tp-sys-grid" aria-busy="true">
					{["API", "Database", "Worker", "Job Queue"].map((name) => (
						<div key={name} className="tp-sys-card is-skeleton">
							<span className="tp-sys-card-label">{name}</span>
							<div className="tp-skel-bar" />
							<div className="tp-skel-bar is-short" />
						</div>
					))}
				</div>
			) : (
				<SystemMetricsGrid health={health.data} />
			)}

			<PipelineDiagram />
		</div>
	);
}

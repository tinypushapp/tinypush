import { errorMessage } from "../../../api.ts";
import {
	Icon,
	PageHeader,
	SkeletonTiles,
} from "../../../components/shared/index.ts";
import { useSystemHealth } from "../hooks/useSystemHealth.ts";
import { formatAgo, type HealthStatus } from "../utils/formatters.ts";
import { PipelineDiagram } from "./PipelineDiagram.tsx";
import { StatusBadge } from "./StatusBadge.tsx";
import { SystemMetricsGrid } from "./SystemMetricsGrid.tsx";
import "../system.css";

const HEALTH_POLL_MS = 10_000;

export function SystemPage() {
	const health = useSystemHealth(HEALTH_POLL_MS);
	const overallStatus: HealthStatus = health.error
		? "down"
		: (health.data?.status ?? "unknown");

	return (
		<div className="tp-page">
			<PageHeader
				title="System health"
				badge={<StatusBadge status={overallStatus} />}
				subtitle={
					health.data
						? `Checked ${formatAgo(health.data.checkedAt)}. Refreshes every 10 seconds.`
						: "Checking…"
				}
				actions={
					<button
						type="button"
						className="tp-btn"
						onClick={() => void health.refetch()}
						disabled={health.isFetching}
					>
						<Icon
							name="refresh"
							size={15}
							className={health.isFetching ? "tp-icon-spin" : undefined}
						/>
						Refresh
					</button>
				}
			/>

			{health.error ? (
				<div className="tp-error-banner" role="alert">
					<div>
						<strong>Unable to reach the API</strong>
						<p className="tp-page-sub">
							{errorMessage(health.error)}. Check that the API server is
							running.
						</p>
					</div>
					<button
						type="button"
						className="tp-btn tp-btn-sm"
						onClick={() => void health.refetch()}
					>
						Retry
					</button>
				</div>
			) : health.isLoading || !health.data ? (
				<SkeletonTiles count={4} />
			) : (
				<SystemMetricsGrid health={health.data} />
			)}

			<PipelineDiagram />
		</div>
	);
}

import { formatAgo, type HealthStatus } from "../utils/formatters.ts";
import { StatusBadge } from "./StatusBadge.tsx";

interface SystemHeaderProps {
	status: HealthStatus;
	checkedAt: string | undefined;
	isFetching: boolean;
	onRefresh: () => void;
}

export function SystemHeader({
	status,
	checkedAt,
	isFetching,
	onRefresh,
}: SystemHeaderProps) {
	return (
		<header className="tp-sys-header">
			<div>
				<div className="tp-sys-title-row">
					<h1>System</h1>
					<StatusBadge status={status} />
				</div>
				<p className="tp-sys-subtitle">
					{checkedAt
						? `Last checked ${formatAgo(checkedAt)} · auto-refreshes every 10s`
						: "Checking infrastructure health..."}
				</p>
			</div>

			<button
				type="button"
				className="tp-sys-refresh"
				onClick={onRefresh}
				disabled={isFetching}
			>
				{isFetching ? "Refreshing..." : "Refresh"}
			</button>
		</header>
	);
}

import { useMemo } from "react";
import { Link } from "react-router";
import {
	BarChart,
	EmptyState,
	ErrorBanner,
	Skeleton,
} from "../../../components/shared/index.ts";
import { daysBetween, lastDays, timeZone } from "../../../hooks/useFilters.ts";
import { toChartPoints, useProjectStats } from "../../stats/index.ts";

const DAYS = 14;

interface ActivityCardProps {
	project: { id: string; name: string };
}

export function ActivityCard({ project }: ActivityCardProps) {
	const { start, end } = useMemo(() => lastDays(DAYS), []);
	const stats = useProjectStats(project.id, {
		from: start.toISOString(),
		tz: timeZone,
	});
	const sent = stats.data?.totals.sent ?? 0;

	return (
		<section className="tp-card">
			<div className="tp-card-head">
				<div>
					<h2 className="tp-card-title">Notifications sent</h2>
					<p className="tp-card-desc">
						{project.name} · last {DAYS} days
						{stats.data && ` · ${sent.toLocaleString()} total`}
					</p>
				</div>
				<Link to={`/projects/${project.id}/overview`} className="tp-card-link">
					View overview
				</Link>
			</div>
			<ErrorBanner error={stats.error} onRetry={() => void stats.refetch()} />
			{stats.isLoading && <Skeleton height={228} />}
			{stats.data &&
				(sent > 0 ? (
					<BarChart
						points={toChartPoints(stats.data.daily, daysBetween(start, end))}
						valueLabel="Sent"
					/>
				) : (
					<EmptyState
						title="Nothing sent yet"
						description={`Notifications sent from ${project.name} show up here by day.`}
						action={
							<Link
								to={`/projects/${project.id}/notifications?compose=1`}
								className="tp-btn tp-btn-sm"
							>
								Send a test
							</Link>
						}
					/>
				))}
		</section>
	);
}

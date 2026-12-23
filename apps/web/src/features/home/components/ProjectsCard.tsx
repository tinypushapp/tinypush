import { Link } from "react-router";
import {
	EmptyState,
	ErrorBanner,
	SkeletonTable,
	TimeDisplay,
} from "../../../components/shared/index.ts";
import { useProjectsList } from "../../projects/index.ts";

const MAX_ROWS = 6;

export function ProjectsCard() {
	const projects = useProjectsList();
	const list = projects.data?.data ?? [];

	return (
		<section className="tp-card is-flush">
			<div className="tp-card-head">
				<h2 className="tp-card-title">Projects</h2>
				<Link to="/projects" className="tp-card-link">
					View all
				</Link>
			</div>
			<ErrorBanner
				error={projects.error}
				onRetry={() => void projects.refetch()}
			/>
			{projects.isLoading && <SkeletonTable rows={3} columns={4} />}
			{projects.isSuccess && list.length === 0 && (
				<EmptyState title="No projects yet" />
			)}
			{list.length > 0 && (
				<div className="tp-table-wrap">
					<table className="tp-table">
						<thead>
							<tr>
								<th>Name</th>
								<th className="is-num">Sent 24h</th>
								<th className="is-num">API keys</th>
								<th>Last sent</th>
							</tr>
						</thead>
						<tbody>
							{list.slice(0, MAX_ROWS).map((p) => (
								<tr key={p.id}>
									<td>
										<Link
											to={`/projects/${p.id}/overview`}
											className="tp-row-link"
										>
											{p.name}
										</Link>
									</td>
									<td className="is-num">{p.sentLast24h.toLocaleString()}</td>
									<td className="is-num">{p.activeApiKeys}</td>
									<td>
										{p.lastNotificationAt ? (
											<TimeDisplay value={p.lastNotificationAt} relative />
										) : (
											<span className="muted">Never</span>
										)}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			)}
		</section>
	);
}

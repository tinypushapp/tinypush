import { useState } from "react";
import { Link } from "react-router";
import {
	EmptyState,
	ErrorBanner,
	Icon,
	PageHeader,
	Skeleton,
	TimeDisplay,
} from "../../../components/shared/index.ts";
import { useProjectsList } from "../hooks/useProjects.ts";
import { CreateProjectDialog } from "./CreateProjectDialog.tsx";
import "../projects.css";

export function ProjectsPage() {
	const projects = useProjectsList();
	const [isCreateOpen, setIsCreateOpen] = useState(false);

	const list = projects.data?.data ?? [];

	return (
		<div className="tp-page">
			<PageHeader
				title="Projects"
				subtitle="Each project has its own API keys, users and notifications."
				actions={
					<button
						type="button"
						className="tp-btn tp-btn-accent"
						onClick={() => setIsCreateOpen(true)}
					>
						<Icon name="plus" size={15} />
						New project
					</button>
				}
			/>

			<ErrorBanner
				error={projects.error}
				onRetry={() => void projects.refetch()}
			/>

			{projects.isLoading ? (
				<div className="tp-projects-grid" aria-busy="true">
					{[1, 2, 3].map((i) => (
						<div key={i} className="tp-project-card">
							<Skeleton width="45%" height={18} />
							<Skeleton width="80%" height={12} />
							<Skeleton height={40} />
							<Skeleton width="60%" height={12} />
						</div>
					))}
				</div>
			) : projects.isSuccess && list.length === 0 ? (
				<EmptyState
					title="No projects yet"
					description="Create your first project to generate an API key and start sending live notifications."
					action={
						<button
							type="button"
							className="tp-btn tp-btn-accent tp-btn-sm"
							onClick={() => setIsCreateOpen(true)}
						>
							Create project
						</button>
					}
				/>
			) : (
				<div className="tp-projects-grid">
					{list.map((p) => (
						<div key={p.id} className="tp-project-card">
							<Link
								to={`/projects/${p.id}/overview`}
								className="tp-project-card-top"
							>
								<div>
									<div className="tp-project-name">{p.name}</div>
									<div className="tp-project-id">{p.id}</div>
								</div>
								<Icon name="chevronRight" />
							</Link>
							<dl className="tp-project-metrics">
								<div>
									<dt>Sent 24h</dt>
									<dd>{p.sentLast24h.toLocaleString()}</dd>
								</div>
								<div>
									<dt>API keys</dt>
									<dd>{p.activeApiKeys}</dd>
								</div>
								<div>
									<dt>Last sent</dt>
									<dd>
										{p.lastNotificationAt ? (
											<TimeDisplay value={p.lastNotificationAt} relative />
										) : (
											"Never"
										)}
									</dd>
								</div>
							</dl>
							<div className="tp-project-card-foot">
								<span>
									Created <TimeDisplay value={p.createdAt} relative />
								</span>
								<div className="tp-project-quicklinks">
									<Link to={`/projects/${p.id}/notifications`}>
										Notifications
									</Link>
									<Link to={`/projects/${p.id}/api-keys`}>API keys</Link>
								</div>
							</div>
						</div>
					))}
				</div>
			)}

			<CreateProjectDialog
				open={isCreateOpen}
				onClose={() => setIsCreateOpen(false)}
			/>
		</div>
	);
}

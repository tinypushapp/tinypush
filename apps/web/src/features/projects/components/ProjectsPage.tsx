import { useState } from "react";
import { Link } from "react-router";
import {
	EmptyState,
	ErrorBanner,
	PageHeader,
	TimeDisplay,
} from "../../../components/shared/index.ts";
import { useProjectsList } from "../hooks/useProjects.ts";
import { CreateProjectDialog } from "./CreateProjectDialog.tsx";
import "../projects.css";

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

function relativeTime(value: string) {
	const minutes = Math.round((new Date(value).getTime() - Date.now()) / 60_000);
	if (Math.abs(minutes) < 60) return rtf.format(minutes, "minute");
	const hours = Math.round(minutes / 60);
	if (Math.abs(hours) < 48) return rtf.format(hours, "hour");
	return rtf.format(Math.round(hours / 24), "day");
}

export function ProjectsPage() {
	const projects = useProjectsList();
	const [isCreateOpen, setIsCreateOpen] = useState(false);

	const list = projects.data?.data ?? [];

	return (
		<div className="tp-page">
			<PageHeader
				eyebrow="Workspace"
				title="Projects"
				subtitle="Each project has its own API keys, end-user streams, and notification history."
				actions={
					<button
						type="button"
						className="tp-btn tp-btn-accent"
						onClick={() => setIsCreateOpen(true)}
					>
						+ New project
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
							<div className="tp-skel" style={{ height: 20, width: "55%" }} />
							<div className="tp-skel" style={{ height: 14, width: "80%" }} />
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
							+ Create project
						</button>
					}
				/>
			) : (
				<div className="tp-projects-grid">
					{list.map((p) => (
						<div key={p.id} className="tp-project-card">
							<Link to={`/projects/${p.id}`} className="tp-project-card-top">
								<div>
									<div className="tp-project-name">{p.name}</div>
									<div className="tp-project-id">{p.id}</div>
								</div>
								<span className="tp-pill">Open →</span>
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
										{p.lastNotificationAt
											? relativeTime(p.lastNotificationAt)
											: "Never"}
									</dd>
								</div>
							</dl>
							<div className="tp-project-card-foot">
								<span>
									Created <TimeDisplay value={p.createdAt} />
								</span>
								<div className="tp-project-quicklinks">
									<Link to={`/projects/${p.id}/notifications`}>Feed</Link>
									<Link to={`/projects/${p.id}/api-keys`}>Keys</Link>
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

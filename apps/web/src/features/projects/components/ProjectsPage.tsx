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

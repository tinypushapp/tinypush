import { Outlet, useLocation } from "react-router";
import { ErrorBanner, PageHeader } from "../../../components/shared/index.ts";
import { CLIENT_DEMO_URL } from "../../../lib/config.ts";
import { useProject, useProjectId } from "../hooks/useProjects.ts";
import "../projects.css";

const SECTION_LABELS: Record<string, { title: string; subtitle: string }> = {
	overview: {
		title: "Overview",
		subtitle: "Live SSE presence, daily volume, and category engagement.",
	},
	notifications: {
		title: "Notifications",
		subtitle: "Inspect delivery lifecycle, test payloads, and debug live SSE.",
	},
	users: {
		title: "Users & Presence",
		subtitle: "Active SSE connections and per-recipient delivery counts.",
	},
	"api-keys": {
		title: "API Keys",
		subtitle: "Manage server keys and integrate TinyPush into your stack.",
	},
	settings: {
		title: "Project Settings",
		subtitle: "Project identity, Web Push configuration, and danger zone.",
	},
};

export function ProjectLayout() {
	const projectId = useProjectId();
	const project = useProject(projectId);
	const location = useLocation();
	const segment = location.pathname.split("/")[3] ?? "overview";
	const meta = SECTION_LABELS[segment] ?? SECTION_LABELS.overview;

	return (
		<div className="tp-project-shell">
			<PageHeader
				eyebrow={project.data?.name ?? "Project"}
				title={meta.title}
				subtitle={meta.subtitle}
				actions={
					<a
						href={CLIENT_DEMO_URL}
						target="_blank"
						rel="noopener noreferrer"
						className="tp-btn tp-btn-secondary tp-btn-sm"
					>
						Client Demo ↗
					</a>
				}
			/>

			<ErrorBanner
				error={project.error}
				onRetry={() => void project.refetch()}
			/>

			{project.isLoading && (
				<div className="tp-card" aria-busy="true">
					<div className="tp-skel" style={{ height: 24, width: "40%" }} />
				</div>
			)}

			{project.isSuccess && <Outlet />}
		</div>
	);
}

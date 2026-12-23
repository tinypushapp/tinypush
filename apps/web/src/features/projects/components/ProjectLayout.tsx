import { Outlet, useLocation } from "react-router";
import { ErrorBanner, PageHeader } from "../../../components/shared/index.ts";
import { useProject, useProjectId } from "../hooks/useProjects.ts";
import "../projects.css";

const SECTION_LABELS: Record<string, { title: string; subtitle: string }> = {
	overview: {
		title: "Overview",
		subtitle: "Who is online, how much you send, and what gets read.",
	},
	notifications: {
		title: "Notifications",
		subtitle: "Every notification sent from this project, newest first.",
	},
	users: {
		title: "Users",
		subtitle: "People you have notified, and who is connected right now.",
	},
	testbed: {
		title: "Live testbed",
		subtitle: "Act as one of your users and watch notifications arrive.",
	},
	"api-keys": {
		title: "API keys",
		subtitle: "Keys for your backend, with code to get started.",
	},
	settings: {
		title: "Project settings",
		subtitle: "Name, web push and deletion.",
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
			<PageHeader title={meta.title} subtitle={meta.subtitle} />

			<ErrorBanner
				error={project.error}
				onRetry={() => void project.refetch()}
			/>

			{/* Not held back until the project is in: pages load their data beside it. */}
			{!project.error && <Outlet />}
		</div>
	);
}

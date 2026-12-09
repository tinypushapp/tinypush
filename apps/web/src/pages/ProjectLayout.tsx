import { getProject } from "@tinypush/sdk";
import { useQuery } from "@tanstack/react-query";
import { Link, NavLink, Outlet, useParams } from "react-router";
import { unwrap } from "../api.ts";
import { ErrorText } from "../components.tsx";

export const useProjectId = () => useParams().projectId as string;

export const useProject = () => {
	const projectId = useProjectId();
	return useQuery({
		queryKey: ["project", projectId],
		queryFn: () => unwrap(getProject({ path: { projectId } })),
	});
};

export function ProjectLayout() {
	const project = useProject();
	return (
		<>
			<p className="small">
				<Link to="/projects">← Projects</Link>
			</p>
			<h1>{project.data?.name ?? "…"}</h1>
			<ErrorText error={project.error} />
			<nav className="tabs">
				<NavLink className="tab" to="overview">
					Overview
				</NavLink>
				<NavLink className="tab" to="notifications">
					Notifications
				</NavLink>
				<NavLink className="tab" to="users">
					Users
				</NavLink>
				<NavLink className="tab" to="api-keys">
					API keys
				</NavLink>
				<NavLink className="tab" to="settings">
					Settings
				</NavLink>
			</nav>
			{project.isSuccess && <Outlet />}
		</>
	);
}

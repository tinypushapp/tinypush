import { useParams } from "react-router";
import { session } from "../../../session.ts";
import { useProjectsList } from "./useProjects.ts";

/** The project in the URL, else the one opened last, else the first. */
export function useActiveProject({ enabled = true } = {}) {
	const { projectId } = useParams();
	const projects = useProjectsList({ enabled });
	const list = projects.data?.data ?? [];
	const savedId = session.getProjectId();
	const activeProject =
		list.find((p) => p.id === projectId) ??
		list.find((p) => p.id === savedId) ??
		list[0];
	return { projects, list, activeProject };
}

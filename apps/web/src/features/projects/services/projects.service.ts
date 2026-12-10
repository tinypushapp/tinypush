import {
	createProject,
	deleteProject,
	getProject,
	listProjects,
	updateProject,
} from "@tinypush/sdk";
import { unwrap } from "../../../api.ts";

export const projectsService = {
	list() {
		return unwrap(listProjects());
	},
	get(projectId: string) {
		return unwrap(getProject({ path: { projectId } }));
	},
	create(name: string) {
		return unwrap(createProject({ body: { name } }));
	},
	update(projectId: string, name: string) {
		return unwrap(updateProject({ path: { projectId }, body: { name } }));
	},
	remove(projectId: string) {
		return unwrap(deleteProject({ path: { projectId } }));
	},
};

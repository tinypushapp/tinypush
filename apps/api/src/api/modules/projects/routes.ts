import { route } from "../../http/route.js";
import {
	createProject,
	deleteProject,
	getProject,
	listProjects,
	updateProject,
} from "./handlers.js";
import { project, projectBody, projectList, projectParams } from "./schemas.js";

const tags = ["Projects"];

export const projectRoutes = [
	route({
		method: "get",
		path: "/v1/projects",
		summary: "List projects",
		tags,
		auth: "user",
		response: projectList,
		handler: listProjects,
	}),
	route({
		method: "post",
		path: "/v1/projects",
		summary: "Create a project",
		tags,
		auth: "user",
		body: projectBody,
		response: project,
		status: 201,
		handler: createProject,
	}),
	route({
		method: "get",
		path: "/v1/projects/:projectId",
		summary: "Get a project",
		tags,
		auth: "user",
		params: projectParams,
		response: project,
		handler: getProject,
	}),
	route({
		method: "patch",
		path: "/v1/projects/:projectId",
		summary: "Rename a project",
		tags,
		auth: "user",
		params: projectParams,
		body: projectBody,
		response: project,
		handler: updateProject,
	}),
	route({
		method: "delete",
		path: "/v1/projects/:projectId",
		summary: "Delete a project with its API keys and notifications",
		tags,
		auth: "user",
		params: projectParams,
		ownerOnly: true,
		handler: deleteProject,
	}),
];

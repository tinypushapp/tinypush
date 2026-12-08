import { route } from "../../http/route.js";
import { projectParams } from "../projects/schemas.js";
import { getProjectStats, listProjectUsers } from "./handlers.js";
import { getProjectPresence } from "./presence.js";
import {
	presenceResponse,
	statsQuery,
	statsResponse,
	usersQuery,
	usersResponse,
} from "./schemas.js";

const tags = ["Stats"];

export const statsRoutes = [
	route({
		method: "get",
		path: "/v1/projects/:projectId/stats",
		summary: "Sent / seen / read / archived counts, daily and by category",
		tags,
		auth: "user",
		params: projectParams,
		query: statsQuery,
		response: statsResponse,
		handler: getProjectStats,
	}),
	route({
		method: "get",
		path: "/v1/projects/:projectId/users",
		summary: "Recipients in a project with per-user counts",
		tags,
		auth: "user",
		params: projectParams,
		query: usersQuery,
		response: usersResponse,
		handler: listProjectUsers,
	}),
	route({
		method: "get",
		path: "/v1/projects/:projectId/presence",
		summary: "Users connected to the live inbox stream right now",
		tags,
		auth: "user",
		params: projectParams,
		response: presenceResponse,
		handler: getProjectPresence,
	}),
];

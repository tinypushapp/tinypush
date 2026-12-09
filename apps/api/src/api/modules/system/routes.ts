import { route } from "../../http/route.js";
import { getSystemHealth } from "./handlers.js";
import { healthResponse } from "./schemas.js";

export const systemRoutes = [
	route({
		method: "get",
		path: "/v1/system/health",
		summary:
			"Health of the API, database, worker and job queue (shared by every organization)",
		tags: ["System"],
		auth: "user",
		response: healthResponse,
		handler: getSystemHealth,
	}),
];

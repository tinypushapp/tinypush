import { route } from "../../http/route.js";
import { projectParams } from "../projects/schemas.js";
import { createApiKey, listApiKeys, revokeApiKey } from "./handlers.js";
import {
	apiKeyList,
	apiKeyParams,
	createApiKeyBody,
	createdApiKey,
} from "./schemas.js";

const tags = ["API keys"];

export const apiKeyRoutes = [
	route({
		method: "get",
		path: "/v1/projects/:projectId/api-keys",
		summary: "List a project's API keys",
		tags,
		auth: "user",
		params: projectParams,
		response: apiKeyList,
		handler: listApiKeys,
	}),
	route({
		method: "post",
		path: "/v1/projects/:projectId/api-keys",
		summary: "Create an API key for a project",
		tags,
		auth: "user",
		params: projectParams,
		body: createApiKeyBody,
		response: createdApiKey,
		status: 201,
		handler: createApiKey,
	}),
	route({
		method: "delete",
		path: "/v1/projects/:projectId/api-keys/:keyId",
		summary: "Revoke an API key",
		tags,
		auth: "user",
		params: apiKeyParams,
		handler: revokeApiKey,
	}),
];

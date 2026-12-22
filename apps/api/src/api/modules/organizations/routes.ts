import { route } from "../../http/route.js";
import { getOrganization, updateOrganization } from "./handlers.js";
import { organization, updateOrganizationBody } from "./schemas.js";

const tags = ["Organization"];

export const organizationRoutes = [
	route({
		method: "get",
		path: "/v1/organization",
		summary: "Get your organization",
		tags,
		auth: "user",
		response: organization,
		allowSuspended: true,
		handler: getOrganization,
	}),
	route({
		method: "patch",
		path: "/v1/organization",
		summary: "Rename your organization",
		tags,
		auth: "user",
		body: updateOrganizationBody,
		ownerOnly: true,
		response: organization,
		handler: updateOrganization,
	}),
];

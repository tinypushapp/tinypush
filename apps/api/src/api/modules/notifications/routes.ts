import { route } from "../../http/route.js";
import { projectParams } from "../projects/schemas.js";
import {
	deleteNotification,
	getNotification,
	getProjectNotification,
	listNotifications,
	listProjectNotifications,
	sendNotification,
	sendProjectNotification,
} from "./handlers.js";
import {
	listQuery,
	notification,
	notificationPage,
	notificationParams,
	projectNotificationParams,
	sendBody,
	sendHeaders,
	sendResponse,
} from "./schemas.js";

const tags = ["Notifications"];

export const notificationRoutes = [
	// Server-to-server, with a project API key.
	route({
		method: "post",
		path: "/v1/notifications",
		summary: "Send a notification to one or more users",
		tags,
		auth: "apiKey",
		headers: sendHeaders,
		body: sendBody,
		response: sendResponse,
		status: 201,
		handler: sendNotification,
	}),
	route({
		method: "get",
		path: "/v1/notifications",
		summary: "List notifications in the API key's project",
		tags,
		auth: "apiKey",
		query: listQuery,
		response: notificationPage,
		handler: listNotifications,
	}),
	route({
		method: "get",
		path: "/v1/notifications/:notificationId",
		summary: "Get a notification",
		tags,
		auth: "apiKey",
		params: notificationParams,
		response: notification,
		handler: getNotification,
	}),
	route({
		method: "delete",
		path: "/v1/notifications/:notificationId",
		summary: "Delete a notification",
		tags,
		auth: "apiKey",
		params: notificationParams,
		handler: deleteNotification,
	}),
	// Dashboard, with a user token.
	route({
		method: "post",
		path: "/v1/projects/:projectId/notifications",
		summary: "Send a test notification (dashboard)",
		tags,
		auth: "user",
		params: projectParams,
		body: sendBody,
		response: sendResponse,
		status: 201,
		handler: sendProjectNotification,
	}),
	route({
		method: "get",
		path: "/v1/projects/:projectId/notifications",
		summary: "List a project's notifications (dashboard)",
		tags,
		auth: "user",
		params: projectParams,
		query: listQuery,
		response: notificationPage,
		handler: listProjectNotifications,
	}),
	route({
		method: "get",
		path: "/v1/projects/:projectId/notifications/:notificationId",
		summary: "Get a project's notification (dashboard)",
		tags,
		auth: "user",
		params: projectNotificationParams,
		response: notification,
		handler: getProjectNotification,
	}),
];

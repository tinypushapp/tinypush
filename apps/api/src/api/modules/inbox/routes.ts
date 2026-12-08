import { route } from "../../http/route.js";
import {
	createEndUserToken,
	inboxCounts,
	listInbox,
	markAllInbox,
	updateInboxItem,
} from "./handlers.js";
import {
	counts,
	inboxItem,
	inboxPage,
	inboxParams,
	inboxQuery,
	markAllBody,
	streamQuery,
	tokenBody,
	tokenResponse,
	updateBody,
	updatedCount,
} from "./schemas.js";
import { streamInbox } from "./stream.js";

const tags = ["Inbox"];

export const inboxRoutes = [
	route({
		method: "post",
		path: "/v1/end-user-tokens",
		summary:
			"Issue a short-lived inbox token for one of your users (call from your backend)",
		tags,
		auth: "apiKey",
		body: tokenBody,
		response: tokenResponse,
		status: 201,
		handler: createEndUserToken,
	}),
	route({
		method: "get",
		path: "/v1/inbox/notifications",
		summary: "The current user's notifications",
		tags,
		auth: "endUser",
		query: inboxQuery,
		response: inboxPage,
		handler: listInbox,
	}),
	route({
		method: "get",
		path: "/v1/inbox/count",
		summary: "Unread and unseen counts (archived excluded)",
		tags,
		auth: "endUser",
		response: counts,
		handler: inboxCounts,
	}),
	route({
		method: "patch",
		path: "/v1/inbox/notifications/:notificationId",
		summary: "Mark one notification seen / read / archived (or undo)",
		tags,
		auth: "endUser",
		params: inboxParams,
		body: updateBody,
		response: inboxItem,
		handler: updateInboxItem,
	}),
	route({
		method: "post",
		path: "/v1/inbox/mark-all",
		summary: "Mark all (optionally one category) seen, read or archived",
		tags,
		auth: "endUser",
		body: markAllBody,
		response: updatedCount,
		handler: markAllInbox,
	}),
	route({
		method: "get",
		path: "/v1/inbox/stream",
		summary: "Live notifications and counts (Server-Sent Events)",
		tags,
		auth: "endUser",
		tokenInQuery: true,
		stream: true,
		query: streamQuery,
		handler: streamInbox,
	}),
];

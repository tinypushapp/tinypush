import {
	createProjectEndUserToken,
	inboxCounts,
	listInbox,
	markAllInbox,
	updateInboxItem,
} from "@tinypush/sdk";
import { unwrap } from "../../../api.ts";

export type InboxTab = "inbox" | "unread" | "archived";

const endUserHeaders = (token: string) => ({
	auth: token,
	headers: { Authorization: `Bearer ${token}` },
});

export const testbedService = {
	issueToken(projectId: string, userId: string) {
		return unwrap(
			createProjectEndUserToken({
				path: { projectId },
				body: { userId },
			}),
		);
	},

	getCounts(token: string) {
		return unwrap(inboxCounts({ ...endUserHeaders(token) }));
	},

	listInbox(token: string, status: InboxTab) {
		return unwrap(
			listInbox({
				query: { status, limit: 30 },
				...endUserHeaders(token),
			}),
		);
	},

	updateItem(
		token: string,
		notificationId: string,
		body: { seen?: boolean; read?: boolean; archived?: boolean },
	) {
		return unwrap(
			updateInboxItem({
				path: { notificationId },
				body,
				...endUserHeaders(token),
			}),
		);
	},

	markAll(token: string, action: "seen" | "read" | "archived") {
		return unwrap(
			markAllInbox({
				body: { action },
				...endUserHeaders(token),
			}),
		);
	},
};

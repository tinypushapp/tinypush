import {
	createEndUserToken,
	inboxCounts,
	listInbox,
	listProjectNotifications,
	sendProjectNotification,
	updateInboxItem,
} from "@tinypush/sdk";
import { unwrap } from "../../../api.ts";

export type SendNotificationBody = Parameters<
	typeof sendProjectNotification
>[0]["body"];

export interface NotificationsQueryParams {
	limit: number;
	cursor?: string;
	from?: string;
	to?: string;
	category?: string;
	userId?: string;
}

export const notificationsService = {
	list(projectId: string, query: NotificationsQueryParams) {
		return unwrap(
			listProjectNotifications({
				path: { projectId },
				query,
			}),
		);
	},
	send(projectId: string, body: SendNotificationBody) {
		return unwrap(
			sendProjectNotification({
				path: { projectId },
				body,
			}),
		);
	},
	createEndUserToken(apiKey: string, userId: string) {
		return unwrap(
			createEndUserToken({
				body: { userId },
				auth: apiKey,
				headers: { "X-API-Key": apiKey },
			}),
		);
	},
	listTestInbox(endUserToken: string) {
		return unwrap(
			listInbox({
				query: { limit: 10 },
				auth: endUserToken,
				headers: { Authorization: `Bearer ${endUserToken}` },
			}),
		);
	},
	getTestInboxCounts(endUserToken: string) {
		return unwrap(
			inboxCounts({
				auth: endUserToken,
				headers: { Authorization: `Bearer ${endUserToken}` },
			}),
		);
	},
	updateTestInboxItem(
		endUserToken: string,
		notificationId: string,
		body: { seen?: boolean; read?: boolean; archived?: boolean },
	) {
		return unwrap(
			updateInboxItem({
				path: { notificationId },
				body,
				auth: endUserToken,
				headers: { Authorization: `Bearer ${endUserToken}` },
			}),
		);
	},
};

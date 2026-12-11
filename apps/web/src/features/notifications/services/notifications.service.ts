import {
	listProjectNotifications,
	sendProjectNotification,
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
};

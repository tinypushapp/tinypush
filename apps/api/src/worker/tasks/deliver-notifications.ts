import { and, eq, inArray } from "drizzle-orm";
import type { Task } from "graphile-worker";
import { db, schema } from "../../core/db/index.js";
import { publish } from "../../core/events.js";
import { jobs } from "../../core/jobs.js";

const { notifications: n } = schema;

/**
 * Delivers freshly sent notifications: one realtime event per recipient, which
 * every API process receives over LISTEN and pushes to that user's open SSE
 * streams. (Web push comes later.) Throwing makes graphile-worker retry.
 */
export const deliverNotifications: Task = async (rawPayload, helpers) => {
	const { projectId, notificationIds } =
    jobs.deliver_notifications.parse(rawPayload);
	const rows = await db
		.select({ id: n.id, userId: n.userId })
		.from(n)
		.where(and(eq(n.projectId, projectId), inArray(n.id, notificationIds)));

	// Rows can be gone if the notification or project was deleted before delivery.
	if (rows.length < notificationIds.length) {
		helpers.logger.warn(
			`${notificationIds.length - rows.length} notification(s) no longer exist`,
		);
	}

	const byUser = Map.groupBy(rows, (r) => r.userId);
	// One transaction: all events go out together, on commit.
	await db.transaction(async (tx) => {
		for (const [userId, items] of byUser) {
			await publish(tx as unknown as typeof db, {
				type: "notification.created",
				projectId,
				userId,
				notificationIds: items.map((i) => i.id),
			});
		}
	});
	helpers.logger.info(
		`delivered ${rows.length} notification(s) to ${byUser.size} user(s) in project ${projectId}`,
	);
};

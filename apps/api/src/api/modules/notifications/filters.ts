import { and, eq, gte, lt } from "drizzle-orm";
import { schema } from "../../../core/db/index.js";
import type { NotificationFilters } from "./schemas.js";

const { notifications } = schema;

/** WHERE clause for one project's notifications, narrowed by the shared filters. */
export const filterNotifications = (
	projectId: string,
	f: NotificationFilters,
) =>
	and(
		eq(notifications.projectId, projectId),
		f.userId ? eq(notifications.userId, f.userId) : undefined,
		f.category ? eq(notifications.category, f.category) : undefined,
		f.from ? gte(notifications.createdAt, new Date(f.from)) : undefined,
		f.to ? lt(notifications.createdAt, new Date(f.to)) : undefined,
	);

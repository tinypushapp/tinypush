import type { TaskList } from "graphile-worker";
import type { JobName } from "../../core/jobs.js";
import { deliverNotifications } from "./deliver-notifications.js";
import { pruneIdempotencyKeys } from "./prune-idempotency-keys.js";
import { prunePresence } from "./prune-presence.js";

export const taskList = {
	deliver_notifications: deliverNotifications,
	prune_idempotency_keys: pruneIdempotencyKeys,
	prune_presence: prunePresence,
} satisfies Record<
	JobName | "prune_idempotency_keys" | "prune_presence",
	TaskList[string]
>;

/** Recurring jobs (graphile-worker crontab syntax). */
export const crontab = `
0 * * * * prune_idempotency_keys
*/5 * * * * prune_presence
`;

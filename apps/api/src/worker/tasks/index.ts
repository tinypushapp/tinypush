import type { TaskList } from "graphile-worker";
import type { JobName } from "../../core/jobs.js";
import { deliverNotifications } from "./deliver-notifications.js";
import { pruneIdempotencyKeys } from "./prune-idempotency-keys.js";
import { pruneInstances } from "./prune-instances.js";
import { prunePresence } from "./prune-presence.js";
import { sendWebPush } from "./send-web-push.js";

export const taskList = {
	deliver_notifications: deliverNotifications,
	send_web_push: sendWebPush,
	prune_idempotency_keys: pruneIdempotencyKeys,
	prune_presence: prunePresence,
	prune_instances: pruneInstances,
} satisfies Record<
	JobName | "prune_idempotency_keys" | "prune_presence" | "prune_instances",
	TaskList[string]
>;

/** Recurring jobs (graphile-worker crontab syntax). */
export const crontab = `
0 * * * * prune_idempotency_keys
*/5 * * * * prune_presence
*/5 * * * * prune_instances
`;

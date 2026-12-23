import type { TaskList } from "graphile-worker";
import type { JobName } from "../../core/jobs.js";
import { announceSignup } from "./announce-signup.js";
import { deliverNotifications } from "./deliver-notifications.js";
import { expireOnHoldPlans } from "./expire-on-hold-plans.js";
import { pruneIdempotencyKeys } from "./prune-idempotency-keys.js";
import { pruneInstances } from "./prune-instances.js";
import { pruneNotifications } from "./prune-notifications.js";
import { prunePresence } from "./prune-presence.js";
import { reportOverage } from "./report-overage.js";
import { sendInvitation } from "./send-invitation.js";
import { sendPasswordReset } from "./send-password-reset.js";
import { sendSignupLink } from "./send-signup-link.js";
import { sendWebPush } from "./send-web-push.js";

export const taskList = {
	deliver_notifications: deliverNotifications,
	send_web_push: sendWebPush,
	send_password_reset: sendPasswordReset,
	send_signup_link: sendSignupLink,
	send_invitation: sendInvitation,
	announce_signup: announceSignup,
	report_overage: reportOverage,
	prune_idempotency_keys: pruneIdempotencyKeys,
	prune_presence: prunePresence,
	prune_instances: pruneInstances,
	prune_notifications: pruneNotifications,
	expire_on_hold_plans: expireOnHoldPlans,
} satisfies Record<
	| JobName
	| "prune_idempotency_keys"
	| "prune_presence"
	| "prune_instances"
	| "prune_notifications"
	| "report_overage"
	| "expire_on_hold_plans",
	TaskList[string]
>;

/** Recurring jobs (graphile-worker crontab syntax). */
export const crontab = `
0 * * * * prune_idempotency_keys
*/5 * * * * prune_presence
*/5 * * * * prune_instances
15 3 * * * prune_notifications
*/5 * * * * report_overage
0 * * * * expire_on_hold_plans
`;

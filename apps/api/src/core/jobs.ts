import { sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "./db/index.js";

/** Every job the worker knows, with its payload schema. */
const notificationBatch = z.object({
	projectId: z.uuid(),
	notificationIds: z.array(z.uuid()).min(1),
});

export const jobs = {
	deliver_notifications: notificationBatch.extend({
		/**
		 * Set from the send's opt-in flag. Defaults to true only for jobs queued
		 * before the flag existed, which were always pushed.
		 */
		webPush: z.boolean().default(true),
	}),
	/** Enqueued by deliver_notifications when web push is on. */
	send_web_push: notificationBatch,
	/**
	 * Carries the address as typed, whether or not it has an account, so the API
	 * does the same work either way. The worker looks up the user.
	 */
	send_password_reset: z.object({ email: z.email() }),
	send_signup_link: z.object({ email: z.email(), name: z.string() }),
	send_invitation: z.object({ invitationId: z.uuid() }),
	/** Tells the operator's Discord channel about a new account. */
	announce_signup: z.object({
		userId: z.uuid(),
		via: z.enum(["email", "google", "github", "invitation"]),
	}),
} as const;

export type SignupMethod = z.output<typeof jobs.announce_signup>["via"];

export type JobName = keyof typeof jobs;
export type JobPayload<N extends JobName> = z.input<(typeof jobs)[N]>;

/**
 * Enqueues a job using the caller's transaction, so the job only exists if the
 * transaction commits (no outbox needed). The worker is woken by LISTEN/NOTIFY.
 */
export async function enqueue<N extends JobName>(
	tx: Pick<Db, "execute">,
	name: N,
	payload: JobPayload<N>,
	opts: { maxAttempts?: number } = {},
) {
	await tx.execute(
		sql`select graphile_worker.add_job(${name}, ${JSON.stringify(payload)}::json, max_attempts => ${opts.maxAttempts ?? 10})`,
	);
}

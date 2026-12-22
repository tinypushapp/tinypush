import { eq } from "drizzle-orm";
import type { Task } from "graphile-worker";
import { config } from "../../core/config.js";
import { db, schema } from "../../core/db/index.js";
import { sendLinkEmail } from "../../core/email.js";
import { jobs } from "../../core/jobs.js";
import {
	PASSWORD_RESET_MINUTES,
	signPasswordResetToken,
} from "../../core/password-reset.js";

/**
 * Emails a reset link if the address has an account. The token is made here,
 * so it is never stored in the job table and its lifetime starts at sending.
 */
export const sendPasswordReset: Task = async (payload, helpers) => {
	const { email } = jobs.send_password_reset.parse(payload);
	const user = await db.query.users.findFirst({
		where: eq(schema.users.email, email),
	});
	if (!user) return;

	const token = await signPasswordResetToken(user);
	// In the fragment, which browsers don't send to servers or in Referer.
	const link = `${new URL("/reset-password", config.appUrl)}#token=${token}`;
	await sendLinkEmail({
		to: user.email,
		subject: "Reset your tinypush password",
		intro: "Choose a new password for your tinypush account:",
		button: "Reset password",
		link,
		note: `The link works once and expires in ${PASSWORD_RESET_MINUTES} minutes. If you didn't ask for this, you can ignore this email and your password stays the same.`,
	});
	helpers.logger.info(`sent password reset to user ${user.id}`);
};

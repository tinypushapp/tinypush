import { eq } from "drizzle-orm";
import type { Task } from "graphile-worker";
import { config } from "../../core/config.js";
import { db, schema } from "../../core/db/index.js";
import { sendEmail } from "../../core/email.js";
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
	const note = `The link works once and expires in ${PASSWORD_RESET_MINUTES} minutes. If you didn't ask for this, you can ignore this email and your password stays the same.`;
	await sendEmail({
		to: user.email,
		subject: "Reset your tinypush password",
		text: `Choose a new password for your tinypush account:\n\n${link}\n\n${note}\n`,
		html: `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5;color:#1a1a1a;max-width:480px"><p>Choose a new password for your tinypush account:</p><p><a href="${link}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#1a1a1a;color:#ffffff;text-decoration:none">Reset password</a></p><p style="color:#666666;font-size:13px">${note}</p></div>`,
	});
	helpers.logger.info(`sent password reset to user ${user.id}`);
};

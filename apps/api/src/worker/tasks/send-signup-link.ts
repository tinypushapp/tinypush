import { eq } from "drizzle-orm";
import type { Task } from "graphile-worker";
import { config } from "../../core/config.js";
import { db, schema } from "../../core/db/index.js";
import { sendLinkEmail } from "../../core/email.js";
import { jobs } from "../../core/jobs.js";
import { SIGNUP_LINK_HOURS, signSignupToken } from "../../core/signup-link.js";

/**
 * Emails the link that finishes a signup. If the address already has an
 * account, it says so instead: only the inbox's owner learns that, since the
 * signup page shows the same message either way.
 */
export const sendSignupLink: Task = async (payload) => {
	const { email, name } = jobs.send_signup_link.parse(payload);
	const existing = await db.query.users.findFirst({
		where: eq(schema.users.email, email),
	});
	if (existing) {
		await sendLinkEmail({
			to: email,
			subject: "You already have a tinypush account",
			intro:
				"Someone tried to sign up with this address, but it has an account:",
			button: "Log in",
			link: new URL("/login", config.appUrl).toString(),
			note: `Forgot your password? Set a new one at ${new URL("/forgot-password", config.appUrl)}. If this wasn't you, you can ignore this email.`,
		});
		return;
	}
	const token = await signSignupToken({ email, name });
	await sendLinkEmail({
		to: email,
		subject: "Finish setting up your tinypush account",
		intro: "Confirm your email and choose a password to open your dashboard:",
		button: "Set your password",
		// In the fragment, which browsers don't send to servers or in Referer.
		link: `${new URL("/set-password", config.appUrl)}#token=${token}`,
		note: `The link works once and expires in ${SIGNUP_LINK_HOURS} hours. If you didn't sign up, ignore this email and no account is created.`,
	});
};

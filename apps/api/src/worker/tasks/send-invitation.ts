import { and, eq, gt } from "drizzle-orm";
import type { Task } from "graphile-worker";
import { config } from "../../core/config.js";
import { db, schema } from "../../core/db/index.js";
import { sendLinkEmail } from "../../core/email.js";
import {
	INVITATION_DAYS,
	signInvitationToken,
} from "../../core/invitation-link.js";
import { jobs } from "../../core/jobs.js";

const { invitations, users } = schema;

/**
 * Names the inviter by email address, not the organization: its name is free
 * text, and the page behind the link shows it.
 */
export const sendInvitation: Task = async (payload) => {
	const { invitationId } = jobs.send_invitation.parse(payload);
	const [invitation] = await db
		.select({ email: invitations.email, inviter: users.email })
		.from(invitations)
		.leftJoin(users, eq(users.id, invitations.invitedBy))
		.where(
			and(
				eq(invitations.id, invitationId),
				gt(invitations.expiresAt, new Date()),
			),
		);
	if (!invitation) return; // cancelled or accepted meanwhile
	const token = await signInvitationToken(invitationId);
	await sendLinkEmail({
		to: invitation.email,
		subject: "You're invited to a team on tinypush",
		intro: invitation.inviter
			? `${invitation.inviter} invited you to join their team on tinypush:`
			: "You've been invited to join a team on tinypush:",
		button: "View invitation",
		// In the fragment, which browsers don't send to servers or in Referer.
		link: `${new URL("/accept-invite", config.appUrl)}#token=${token}`,
		note: `The link works once and expires in ${INVITATION_DAYS} days. If you weren't expecting this, you can ignore this email.`,
	});
};

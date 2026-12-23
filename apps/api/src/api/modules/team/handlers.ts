import { and, asc, count, eq, gt, ne } from "drizzle-orm";
import type { z } from "zod";
import { TtlCache } from "../../../core/cache.js";
import { type Db, db, schema } from "../../../core/db/index.js";
import {
	INVITATION_DAYS,
	verifyInvitationToken,
} from "../../../core/invitation-link.js";
import { enqueue } from "../../../core/jobs.js";
import { assertCanAddMember } from "../../../core/limits.js";
import { first, type UserAuth } from "../../http/auth-context.js";
import { HttpError } from "../../http/errors.js";
import { hashPassword } from "../auth/crypto.js";
import {
	createAccount,
	sessionCols,
	sessionFor,
	sessionTokenFor,
} from "../auth/handlers.js";
import { forgetOrgRole } from "../auth/middleware.js";
import {
	lockTeam,
	removeMembership,
	setMemberRole,
	type Tx,
} from "../organizations/memberships.js";
import type {
	acceptInvitationBody,
	createInvitationBody,
	invitationParams,
	invitationTokenBody,
	memberParams,
	switchOrganizationBody,
	updateMemberBody,
} from "./schemas.js";

const { invitations, memberships, organizations, users } = schema;

export async function listMembers({ auth }: { auth: UserAuth }) {
	const data = await db
		.select({
			userId: users.id,
			email: users.email,
			name: users.name,
			role: memberships.role,
			joinedAt: memberships.createdAt,
		})
		.from(memberships)
		.innerJoin(users, eq(users.id, memberships.userId))
		.where(eq(memberships.organizationId, auth.organizationId))
		.orderBy(asc(memberships.createdAt), asc(users.id));
	return { data };
}

export async function updateMember({
	auth,
	params,
	body,
}: {
	auth: UserAuth;
	params: z.output<typeof memberParams>;
	body: z.output<typeof updateMemberBody>;
}) {
	await db.transaction((tx) =>
		setMemberRole(tx, auth.organizationId, params.userId, body.role),
	);
	forgetOrgRole(auth.organizationId, params.userId);
}

export async function removeMember({
	auth,
	params,
}: {
	auth: UserAuth;
	params: z.output<typeof memberParams>;
}) {
	await db.transaction((tx) =>
		removeMembership(tx, auth.organizationId, params.userId),
	);
	forgetOrgRole(auth.organizationId, params.userId);
}

/** A session for the same user in another of their organizations. */
async function sessionIn(auth: UserAuth, organizationId: string) {
	const user = first(
		await db.select(sessionCols).from(users).where(eq(users.id, auth.userId)),
		new HttpError(401, "user_not_found"),
	);
	return { token: await sessionTokenFor({ ...user, organizationId }) };
}

export async function leaveOrganization({ auth }: { auth: UserAuth }) {
	const nextId = await db.transaction((tx) =>
		removeMembership(tx, auth.organizationId, auth.userId),
	);
	forgetOrgRole(auth.organizationId, auth.userId);
	return sessionIn(auth, nextId);
}

export async function listOrganizations({ auth }: { auth: UserAuth }) {
	const data = await db
		.select({
			id: organizations.id,
			name: organizations.name,
			role: memberships.role,
		})
		.from(memberships)
		.innerJoin(organizations, eq(organizations.id, memberships.organizationId))
		.where(eq(memberships.userId, auth.userId))
		.orderBy(asc(memberships.createdAt), asc(organizations.id));
	return { data };
}

/** Also makes it the organization that opens at the next sign-in. */
export async function switchOrganization({
	auth,
	body,
}: {
	auth: UserAuth;
	body: z.output<typeof switchOrganizationBody>;
}) {
	const { organizationId } = body;
	await db.transaction(async (tx) => {
		// Locked, so it can't become the default while the user is being removed.
		first(
			await tx
				.select({ role: memberships.role })
				.from(memberships)
				.where(
					and(
						eq(memberships.organizationId, organizationId),
						eq(memberships.userId, auth.userId),
					),
				)
				.for("update"),
		);
		await tx
			.update(users)
			.set({ organizationId })
			.where(eq(users.id, auth.userId));
	});
	return sessionIn(auth, organizationId);
}

const presentInvitation = (i: typeof invitations.$inferSelect) => ({
	id: i.id,
	email: i.email,
	role: i.role,
	expiresAt: i.expiresAt,
	expired: i.expiresAt <= new Date(),
});

export async function listInvitations({ auth }: { auth: UserAuth }) {
	const rows = await db
		.select()
		.from(invitations)
		.where(eq(invitations.organizationId, auth.organizationId))
		.orderBy(asc(invitations.id));
	return { data: rows.map(presentInvitation) };
}

const MAX_INVITATION_EMAILS_PER_HOUR = 50;
const recentInvitations = new TtlCache<true>(60_000);
const emailsByOrg = new TtlCache<{ sent: number }>(3_600_000);

/** One email per address a minute, and a cap per organization (per process). */
function assertCanEmail(organizationId: string, email: string) {
	const key = `${organizationId}:${email}`;
	if (recentInvitations.get(key))
		throw new HttpError(429, "invitation_just_sent");
	const hour = emailsByOrg.get(organizationId) ?? { sent: 0 };
	if (hour.sent >= MAX_INVITATION_EMAILS_PER_HOUR)
		throw new HttpError(429, "too_many_invitations");
	if (hour.sent === 0) emailsByOrg.set(organizationId, hour);
	hour.sent++;
	recentInvitations.set(key, true);
}

const countMembers = async (tx: Tx, organizationId: string) =>
	(
		await tx
			.select({ total: count() })
			.from(memberships)
			.where(eq(memberships.organizationId, organizationId))
	)[0]?.total ?? 0;

/** Inviting an address again renews its invitation and sends a new email. */
export async function createInvitation({
	auth,
	body,
}: {
	auth: UserAuth;
	body: z.output<typeof createInvitationBody>;
}) {
	const { organizationId } = auth;
	const { email, role } = body;
	return db.transaction(async (tx) => {
		await lockTeam(tx, organizationId);
		const [member] = await tx
			.select({ id: users.id })
			.from(memberships)
			.innerJoin(users, eq(users.id, memberships.userId))
			.where(
				and(
					eq(memberships.organizationId, organizationId),
					eq(users.email, email),
				),
			);
		if (member) throw new HttpError(409, "already_member");

		// Open invitations hold a seat, so everyone invited can join.
		const [open] = await tx
			.select({ total: count() })
			.from(invitations)
			.where(
				and(
					eq(invitations.organizationId, organizationId),
					ne(invitations.email, email),
					gt(invitations.expiresAt, new Date()),
				),
			);
		await assertCanAddMember(
			organizationId,
			(await countMembers(tx, organizationId)) + (open?.total ?? 0),
			tx as unknown as Db,
		);
		assertCanEmail(organizationId, email);

		const values = {
			role,
			invitedBy: auth.userId,
			expiresAt: new Date(Date.now() + INVITATION_DAYS * 86_400_000),
		};
		const invitation = first(
			await tx
				.insert(invitations)
				.values({ organizationId, email, ...values })
				.onConflictDoUpdate({
					target: [invitations.organizationId, invitations.email],
					set: values,
				})
				.returning(),
		);
		await enqueue(
			tx as unknown as Db,
			"send_invitation",
			{ invitationId: invitation.id },
			{ maxAttempts: 5 },
		);
		return presentInvitation(invitation);
	});
}

export async function cancelInvitation({
	auth,
	params,
}: {
	auth: UserAuth;
	params: z.output<typeof invitationParams>;
}) {
	first(
		await db
			.delete(invitations)
			.where(
				and(
					eq(invitations.id, params.invitationId),
					eq(invitations.organizationId, auth.organizationId),
				),
			)
			.returning({ id: invitations.id }),
	);
}

const invalidInvitation = () => new HttpError(400, "invalid_invitation");

async function findInvitation(tx: Tx, token: string) {
	const id = await verifyInvitationToken(token).catch(() => {
		throw invalidInvitation();
	});
	const invitation = first(
		await tx
			.select({
				id: invitations.id,
				email: invitations.email,
				organizationId: organizations.id,
				organizationName: organizations.name,
				suspendedAt: organizations.suspendedAt,
			})
			.from(invitations)
			.innerJoin(
				organizations,
				eq(organizations.id, invitations.organizationId),
			)
			.where(
				and(eq(invitations.id, id), gt(invitations.expiresAt, new Date())),
			),
		invalidInvitation(),
	);
	if (invitation.suspendedAt)
		throw new HttpError(403, "organization_suspended");
	return invitation;
}

/** Uses up the invitation: of two simultaneous requests, one gets a 400. */
async function claimInvitation(tx: Tx, token: string) {
	const { id, organizationId } = await findInvitation(tx, token);
	await lockTeam(tx, organizationId);
	const invitation = first(
		await tx.delete(invitations).where(eq(invitations.id, id)).returning(),
		invalidInvitation(),
	);
	// Its seat was held, but the plan may have changed since.
	await assertCanAddMember(
		organizationId,
		await countMembers(tx, organizationId),
		tx as unknown as Db,
	);
	return invitation;
}

const findUserByEmail = (tx: Tx, email: string) =>
	tx.query.users.findFirst({
		columns: { id: true },
		where: eq(users.email, email),
	});

/** What the page behind the emailed link shows. Changes nothing. */
export async function getInvitation({
	body,
}: {
	body: z.output<typeof invitationTokenBody>;
}) {
	return db.transaction(async (tx) => {
		const { email, organizationName } = await findInvitation(tx, body.token);
		return {
			email,
			organizationName,
			hasAccount: !!(await findUserByEmail(tx, email)),
		};
	});
}

/** For someone new: the link proves the address, so this creates the account. */
export async function acceptInvitation({
	body,
}: {
	body: z.output<typeof acceptInvitationBody>;
}) {
	const passwordHash = await hashPassword(body.password);
	const user = await db.transaction(async (tx) => {
		const { email, organizationId, role } = await claimInvitation(
			tx,
			body.token,
		);
		// The link alone must not open an existing account: log in, then join.
		if (await findUserByEmail(tx, email))
			throw new HttpError(409, "email_taken");
		return createAccount(tx, {
			email,
			name: body.name,
			passwordHash,
			via: "invitation",
			joins: { organizationId, role },
		});
	});
	return sessionFor(user);
}

/** For someone with an account, signed in with the invited address. */
export async function joinOrganization({
	auth,
	body,
}: {
	auth: UserAuth;
	body: z.output<typeof invitationTokenBody>;
}) {
	const organizationId = await db.transaction(async (tx) => {
		const invitation = await claimInvitation(tx, body.token);
		const user = first(
			await tx.select().from(users).where(eq(users.id, auth.userId)),
		);
		if (user.email !== invitation.email)
			throw new HttpError(403, "invitation_for_someone_else");
		await tx.insert(memberships).values({
			organizationId: invitation.organizationId,
			userId: user.id,
			role: invitation.role,
		});
		await tx
			.update(users)
			.set({
				organizationId: invitation.organizationId,
				emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
				onboardingCompletedAt: user.onboardingCompletedAt ?? new Date(),
			})
			.where(eq(users.id, user.id));
		return invitation.organizationId;
	});
	return sessionIn(auth, organizationId);
}

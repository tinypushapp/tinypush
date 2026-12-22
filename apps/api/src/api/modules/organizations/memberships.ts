import { and, asc, count, eq, ne } from "drizzle-orm";
import { type Db, schema } from "../../../core/db/index.js";
import type { OrgRole } from "../../../core/db/schema.js";
import { first } from "../../http/auth-context.js";
import { HttpError } from "../../http/errors.js";

const { memberships, organizations, projects, users } = schema;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const FREE_EMAIL_DOMAINS = new Set([
	"gmail.com",
	"googlemail.com",
	"outlook.com",
	"hotmail.com",
	"live.com",
	"yahoo.com",
	"icloud.com",
	"me.com",
	"proton.me",
	"protonmail.com",
	"example.com",
]);

export const deriveOrganizationName = (
	name: string | undefined,
	email: string,
) => {
	const trimmedName = name?.trim();
	if (trimmedName) {
		return `${trimmedName}'s Workspace`.slice(0, 100);
	}
	const [localPart = "", domain = ""] = email.split("@");
	const cleanDomain = domain.toLowerCase();
	if (cleanDomain && !FREE_EMAIL_DOMAINS.has(cleanDomain)) {
		const company = cleanDomain.split(".")[0]?.replace(/[-_]+/g, " ").trim();
		if (company) {
			const capitalized = company.replace(/\b\w/g, (c) => c.toUpperCase());
			return capitalized.slice(0, 100);
		}
	}
	return (localPart.trim() || "Workspace").slice(0, 100);
};

/** Creates an organization with a default project. The caller adds its owner. */
export async function createOrganization(tx: Tx, name: string) {
	const org = first(
		await tx
			.insert(organizations)
			.values({ name })
			.returning({ id: organizations.id }),
	);
	await tx.insert(projects).values({ organizationId: org.id, name: "Default" });
	return org.id;
}

/**
 * Makes changes to one organization's team wait for each other, so counts of
 * owners and seats stay true. Doesn't block sends, which only reference the row.
 */
export const lockTeam = async (tx: Tx, organizationId: string) =>
	first(
		await tx
			.select({ id: organizations.id })
			.from(organizations)
			.where(eq(organizations.id, organizationId))
			.for("no key update"),
	);

const membershipOf = (organizationId: string, userId: string) =>
	and(
		eq(memberships.organizationId, organizationId),
		eq(memberships.userId, userId),
	);

/** Call with the team locked. */
async function assertAnotherOwner(
	tx: Tx,
	organizationId: string,
	userId: string,
) {
	const [others] = await tx
		.select({ total: count() })
		.from(memberships)
		.where(
			and(
				eq(memberships.organizationId, organizationId),
				eq(memberships.role, "owner"),
				ne(memberships.userId, userId),
			),
		);
	if (!others?.total) throw new HttpError(409, "last_owner");
}

export async function setMemberRole(
	tx: Tx,
	organizationId: string,
	userId: string,
	role: OrgRole,
) {
	await lockTeam(tx, organizationId);
	if (role !== "owner") await assertAnotherOwner(tx, organizationId, userId);
	first(
		await tx
			.update(memberships)
			.set({ role })
			.where(membershipOf(organizationId, userId))
			.returning({ userId: memberships.userId }),
	);
}

/**
 * Ends a membership. Returns the organization the user opens next: another one
 * of theirs, or a new empty one, so that every account keeps somewhere to go.
 */
export async function removeMembership(
	tx: Tx,
	organizationId: string,
	userId: string,
): Promise<string> {
	await lockTeam(tx, organizationId);
	const removed = first(
		await tx
			.delete(memberships)
			.where(membershipOf(organizationId, userId))
			.returning({ role: memberships.role }),
	);
	if (removed.role === "owner")
		await assertAnotherOwner(tx, organizationId, userId);

	const user = first(await tx.select().from(users).where(eq(users.id, userId)));
	if (user.organizationId !== organizationId) return user.organizationId;

	const [other] = await tx
		.select({ id: memberships.organizationId })
		.from(memberships)
		.where(eq(memberships.userId, userId))
		.orderBy(asc(memberships.createdAt))
		.limit(1);
	let nextId = other?.id;
	if (!nextId) {
		nextId = await createOrganization(
			tx,
			deriveOrganizationName(user.name ?? undefined, user.email),
		);
		await tx
			.insert(memberships)
			.values({ organizationId: nextId, userId, role: "owner" });
	}
	await tx
		.update(users)
		.set({ organizationId: nextId })
		.where(eq(users.id, userId));
	return nextId;
}

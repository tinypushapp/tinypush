import { and, eq, isNull, lt, or } from "drizzle-orm";
import type { RequestHandler } from "express";
import { TtlCache } from "../../../core/cache.js";
import { db, schema } from "../../../core/db/index.js";
import type { OrgRole } from "../../../core/db/schema.js";
import { HttpError } from "../../http/errors.js";
import { sha256 } from "./crypto.js";
import { verifyEndUserToken, verifyUserToken } from "./jwt.js";

const bearer = (header?: string) =>
	header?.startsWith("Bearer ") ? header.slice(7).trim() : undefined;

/** Checked on every dashboard request; cached briefly, cleared locally on change. */
const sessionVersions = new TtlCache<number>(15_000);
export const forgetSessionVersion = (userId: string) =>
	sessionVersions.delete(userId);

/** The user's current session version. Throws if the user is gone. */
const currentSessionVersion = (userId: string) =>
	sessionVersions.wrap(userId, async () => {
		const [u] = await db
			.select({ sessionVersion: schema.users.sessionVersion })
			.from(schema.users)
			.where(eq(schema.users.id, userId));
		if (!u) throw new HttpError(401, "invalid_token");
		return u.sessionVersion;
	});

/**
 * Sessions name their organization, so membership is checked on every request
 * too: someone removed from a team is out within the cache time.
 */
const orgRoles = new TtlCache<OrgRole>(15_000);
const orgRoleKey = (organizationId: string, userId: string) =>
	`${organizationId}:${userId}`;
export const forgetOrgRole = (organizationId: string, userId: string) =>
	orgRoles.delete(orgRoleKey(organizationId, userId));

/** The user's role in the organization. Throws if they aren't in it. */
const currentOrgRole = (organizationId: string, userId: string) =>
	orgRoles.wrap(orgRoleKey(organizationId, userId), async () => {
		const { memberships } = schema;
		const [m] = await db
			.select({ role: memberships.role })
			.from(memberships)
			.where(
				and(
					eq(memberships.organizationId, organizationId),
					eq(memberships.userId, userId),
				),
			);
		if (!m) throw new HttpError(401, "invalid_token");
		return m.role;
	});

/** Dashboard users: Authorization: Bearer <jwt> */
export const requireUser: RequestHandler = async (req, _res, next) => {
	const token = bearer(req.headers.authorization);
	if (!token) throw new HttpError(401, "missing_token");
	const claims = await verifyUserToken(token).catch(() => {
		throw new HttpError(401, "invalid_token");
	});
	if (claims.sv !== (await currentSessionVersion(claims.sub))) {
		// The cache may be older than a token issued moments ago: look again.
		forgetSessionVersion(claims.sub);
		if (claims.sv !== (await currentSessionVersion(claims.sub)))
			throw new HttpError(401, "invalid_token");
	}
	req.auth = {
		kind: "user",
		organizationId: claims.org,
		organizationRole: await currentOrgRole(claims.org, claims.sub),
		userId: claims.sub,
	};
	next();
};

/** Owners of the open organization only. Runs after requireUser. */
export const requireOwner: RequestHandler = (req, _res, next) => {
	if (req.auth?.kind !== "user" || req.auth.organizationRole !== "owner")
		throw new HttpError(403, "owner_only");
	next();
};

/** `last_used_at` is refreshed at most this often per key and process. */
const LAST_USED_RESOLUTION_MS = 60_000;
const lastUsedWrites = new Map<string, number>();

/**
 * Records that a key was used, at most once a minute. Writing on every request
 * made all requests with one key queue on that row's lock (~10x slower).
 */
async function touchApiKey(id: string) {
	const now = Date.now();
	if (now - (lastUsedWrites.get(id) ?? 0) < LAST_USED_RESOLUTION_MS) return;
	lastUsedWrites.set(id, now);
	const { apiKeys } = schema;
	await db
		.update(apiKeys)
		.set({ lastUsedAt: new Date(now) })
		.where(
			and(
				eq(apiKeys.id, id),
				// Another API instance may have just written it.
				or(
					isNull(apiKeys.lastUsedAt),
					lt(apiKeys.lastUsedAt, new Date(now - LAST_USED_RESOLUTION_MS)),
				),
			),
		);
}

/** Server-to-server, scoped to one project: X-API-Key: tp_... or Authorization: Bearer tp_... */
export const requireApiKey: RequestHandler = async (req, _res, next) => {
	const key = req.get("x-api-key") ?? bearer(req.headers.authorization);
	if (!key?.startsWith("tp_")) throw new HttpError(401, "missing_api_key");
	const { apiKeys } = schema;
	// A read on every request, so revoking a key takes effect immediately.
	const [row] = await db
		.select({
			id: apiKeys.id,
			organizationId: apiKeys.organizationId,
			projectId: apiKeys.projectId,
		})
		.from(apiKeys)
		.where(and(eq(apiKeys.keyHash, sha256(key)), isNull(apiKeys.revokedAt)));
	if (!row) throw new HttpError(401, "invalid_api_key");
	await touchApiKey(row.id);
	req.auth = {
		kind: "apiKey",
		organizationId: row.organizationId,
		projectId: row.projectId,
		apiKeyId: row.id,
	};
	next();
};

/**
 * End users (browser inbox): Authorization: Bearer <end-user token>.
 * `allowQueryToken` also accepts ?token=, for EventSource, which cannot set headers.
 */
export const requireEndUser =
	({ allowQueryToken = false } = {}): RequestHandler =>
	async (req, _res, next) => {
		const fromQuery =
			allowQueryToken && typeof req.query.token === "string"
				? req.query.token
				: undefined;
		const token = bearer(req.headers.authorization) ?? fromQuery;
		if (!token) throw new HttpError(401, "missing_token");
		try {
			const c = await verifyEndUserToken(token);
			req.auth = {
				kind: "endUser",
				organizationId: c.org,
				projectId: c.project,
				userId: c.sub,
			};
		} catch {
			throw new HttpError(401, "invalid_token");
		}
		next();
	};

/** Role lookups are cached briefly: admin pages poll, and roles rarely change. */
const roleCache = new TtlCache<boolean>(30_000);

/** The database role is the only source of admin rights (see scripts/promote-admin.ts). */
export const isSuperAdmin = (u: { role: string }) => u.role === "admin";

export const forgetAdminRole = (userId: string) => roleCache.delete(userId);

/** Super admins only. Runs after requireUser. */
export const requireAdmin: RequestHandler = async (req, _res, next) => {
	const auth = req.auth;
	if (auth?.kind !== "user") throw new HttpError(401, "unauthenticated");
	const allowed = await roleCache.wrap(auth.userId, async () => {
		const [u] = await db
			.select({ role: schema.users.role, email: schema.users.email })
			.from(schema.users)
			.where(eq(schema.users.id, auth.userId));
		return u ? isSuperAdmin(u) : false;
	});
	if (!allowed) throw new HttpError(403, "forbidden");
	auth.isSuperAdmin = true;
	next();
};

/** Suspension checks run on every request; cached briefly, cleared locally on change. */
const suspendedCache = new TtlCache<boolean>(15_000);
export const forgetOrgSuspension = (orgId: string) =>
	suspendedCache.delete(orgId);

/** Refuses requests from a suspended organization. Runs after an auth middleware. */
export const requireActiveOrg: RequestHandler = async (req, _res, next) => {
	const orgId = req.auth?.organizationId;
	if (!orgId) throw new HttpError(401, "unauthenticated");
	const isSuspended = await suspendedCache.wrap(orgId, async () => {
		const [o] = await db
			.select({ suspendedAt: schema.organizations.suspendedAt })
			.from(schema.organizations)
			.where(eq(schema.organizations.id, orgId));
		return !!o?.suspendedAt;
	});
	if (isSuspended) throw new HttpError(403, "organization_suspended");
	next();
};

import { and, eq, isNull, lt, or } from "drizzle-orm";
import type { RequestHandler } from "express";
import { db, schema } from "../../../core/db/index.js";
import { HttpError } from "../../http/errors.js";
import { sha256 } from "./crypto.js";
import { verifyEndUserToken, verifyUserToken } from "./jwt.js";

const bearer = (header?: string) =>
	header?.startsWith("Bearer ") ? header.slice(7).trim() : undefined;

/** Dashboard users: Authorization: Bearer <jwt> */
export const requireUser: RequestHandler = async (req, _res, next) => {
	const token = bearer(req.headers.authorization);
	if (!token) throw new HttpError(401, "missing_token");
	try {
		const claims = await verifyUserToken(token);
		req.auth = { kind: "user", organizationId: claims.org, userId: claims.sub };
	} catch {
		throw new HttpError(401, "invalid_token");
	}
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

import { and, eq, isNull } from "drizzle-orm";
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

/** Server-to-server, scoped to one project: X-API-Key: nk_... or Authorization: Bearer nk_... */
export const requireApiKey: RequestHandler = async (req, _res, next) => {
	const key = req.get("x-api-key") ?? bearer(req.headers.authorization);
	if (!key?.startsWith("nk_")) throw new HttpError(401, "missing_api_key");
	const { apiKeys } = schema;
	const [row] = await db
		.update(apiKeys)
		.set({ lastUsedAt: new Date() })
		.where(and(eq(apiKeys.keyHash, sha256(key)), isNull(apiKeys.revokedAt)))
		.returning({
			id: apiKeys.id,
			organizationId: apiKeys.organizationId,
			projectId: apiKeys.projectId,
		});
	if (!row) throw new HttpError(401, "invalid_api_key");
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

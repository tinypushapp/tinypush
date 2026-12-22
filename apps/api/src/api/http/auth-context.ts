import type { Request } from "express";
import type { OrgRole } from "../../core/db/schema.js";
import { HttpError } from "./errors.js";

export interface UserAuth {
	kind: "user";
	organizationId: string;
	organizationRole: OrgRole;
	userId: string;
	/** Set by the admin auth mode only. */
	isSuperAdmin?: boolean;
}

export interface ApiKeyAuth {
	kind: "apiKey";
	organizationId: string;
	projectId: string;
	apiKeyId: string;
}

/** A customer's end user, reading their own inbox in one project. */
export interface EndUserAuth {
	kind: "endUser";
	organizationId: string;
	projectId: string;
	/** The customer's own user id. */
	userId: string;
}

export type AuthContext = UserAuth | ApiKeyAuth | EndUserAuth;

declare global {
	namespace Express {
		interface Request {
			auth?: AuthContext;
		}
	}
}

/** Returns the auth context set by requireUser/requireApiKey, or throws 401. */
export function getAuth(req: Request): AuthContext {
	if (!req.auth) throw new HttpError(401, "unauthenticated");
	return req.auth;
}

/** First row of a query result, or throw (404 by default). */
export function first<T>(rows: T[], err = new HttpError(404, "not_found")): T {
	const [row] = rows;
	if (row === undefined) throw err;
	return row;
}

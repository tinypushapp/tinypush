import type { Request, Response, Router } from "express";
import type { z } from "zod";
import {
	requireActiveOrg,
	requireAdmin,
	requireApiKey,
	requireEndUser,
	requireOwner,
	requireUser,
} from "../modules/auth/middleware.js";
import {
	type ApiKeyAuth,
	type EndUserAuth,
	getAuth,
	type UserAuth,
} from "./auth-context.js";

export type AuthMode = "none" | "user" | "admin" | "apiKey" | "endUser";
type Method = "get" | "post" | "put" | "patch" | "delete";
type Schema = z.ZodType;

type AuthFor<A extends AuthMode> = A extends "user" | "admin"
	? UserAuth
	: A extends "apiKey"
		? ApiKeyAuth
		: A extends "endUser"
			? EndUserAuth
			: undefined;

export interface HandlerContext<
	B extends Schema,
	P extends Schema,
	Q extends Schema,
	H extends Schema,
	A extends AuthMode,
> {
	body: z.output<B>;
	params: z.output<P>;
	query: z.output<Q>;
	headers: z.output<H>;
	auth: AuthFor<A>;
	req: Request;
	res: Response;
}

export interface RouteDef<
	B extends Schema = z.ZodUnknown,
	P extends Schema = z.ZodUnknown,
	Q extends Schema = z.ZodUnknown,
	H extends Schema = z.ZodUnknown,
	R extends Schema = z.ZodVoid,
	A extends AuthMode = AuthMode,
> {
	method: Method;
	/** Express-style path, e.g. `/v1/projects/:projectId`. */
	path: string;
	summary: string;
	tags?: string[];
	auth: A;
	body?: B;
	params?: P;
	query?: Q;
	/** Header schema; keys must be lowercase. */
	headers?: H;
	response?: R;
	/** Success status, default 200 (or 204 when there is no response schema). */
	status?: number;
	/** The handler writes the response itself (e.g. Server-Sent Events) and keeps it open. */
	stream?: boolean;
	/** The handler sends a redirect response itself (e.g. OAuth). */
	redirect?: boolean;
	/** user routes only: still answer for a suspended organization (e.g. /v1/me). */
	allowSuspended?: boolean;
	/** user routes only: members of the organization who don't own it get a 403. */
	ownerOnly?: boolean;
	/** endUser routes only: also accept the token as ?token= (for EventSource). */
	tokenInQuery?: boolean;
	handler: (ctx: HandlerContext<B, P, Q, H, A>) => Promise<z.input<R>>;
}

// biome-ignore lint/suspicious/noExplicitAny: heterogeneous route list
export type AnyRoute = RouteDef<any, any, any, any, any, any>;

/** Identity helper that infers handler types from the schemas. */
export const route = <
	B extends Schema = z.ZodUnknown,
	P extends Schema = z.ZodUnknown,
	Q extends Schema = z.ZodUnknown,
	H extends Schema = z.ZodUnknown,
	R extends Schema = z.ZodVoid,
	A extends AuthMode = AuthMode,
>(
	def: RouteDef<B, P, Q, H, R, A>,
) => def;

const authMiddleware = (r: AnyRoute) => {
	switch (r.auth as AuthMode) {
		case "user":
			return [
				requireUser,
				...(r.allowSuspended ? [] : [requireActiveOrg]),
				...(r.ownerOnly ? [requireOwner] : []),
			];
		case "admin":
			return [requireUser, requireAdmin];
		case "apiKey":
			return [requireApiKey, requireActiveOrg];
		case "endUser":
			return [
				requireEndUser({ allowQueryToken: r.tokenInQuery ?? false }),
				requireActiveOrg,
			];
		default:
			return [];
	}
};

export const successStatus = (r: AnyRoute) =>
	r.status ?? (r.response ? 200 : 204);

export function mountRoutes(router: Router, routes: AnyRoute[]) {
	for (const r of routes) {
		router[r.method](r.path, ...authMiddleware(r), async (req, res) => {
			const out = await r.handler({
				body: r.body?.parse(req.body),
				params: r.params?.parse(req.params),
				query: r.query?.parse(req.query),
				headers: r.headers?.parse(req.headers),
				auth: r.auth === "none" ? undefined : getAuth(req),
				req,
				res,
			});
			if (r.stream || r.redirect) return;
			const status = successStatus(r);
			if (status === 204) res.status(204).end();
			else res.status(status).json(out);
		});
	}
	return router;
}

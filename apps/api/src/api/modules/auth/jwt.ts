import { randomUUID } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { config } from "../../../core/config.js";

export interface UserClaims {
	sub: string;
	org: string;
	/** users.session_version when the token was issued. */
	sv: number;
}

export const signUserToken = (c: UserClaims) =>
	new SignJWT({ org: c.org, sv: c.sv })
		.setProtectedHeader({ alg: "HS256" })
		.setSubject(c.sub)
		.setIssuedAt()
		.setExpirationTime(config.jwtTtl)
		.sign(config.jwtSecret);

export async function verifyUserToken(token: string): Promise<UserClaims> {
	const { payload } = await jwtVerify(token, config.jwtSecret, {
		algorithms: ["HS256"],
	});
	// End-user tokens carry an audience; they must never pass as dashboard tokens.
	if (payload.aud !== undefined) throw new Error("not a dashboard token");
	if (typeof payload.sub !== "string" || typeof payload.org !== "string")
		throw new Error("bad claims");
	// Tokens from before session versions have none, which counts as 0.
	const sv = typeof payload.sv === "number" ? payload.sv : 0;
	return { sub: payload.sub, org: payload.org, sv };
}

/** Audience of end-user (inbox) tokens. */
const INBOX_AUDIENCE = "inbox";

export interface EndUserClaims {
	/** The customer's own user id. */
	sub: string;
	org: string;
	project: string;
}

export const signEndUserToken = (c: EndUserClaims, ttlSeconds: number) =>
	new SignJWT({ org: c.org, project: c.project })
		.setProtectedHeader({ alg: "HS256" })
		.setAudience(INBOX_AUDIENCE)
		.setSubject(c.sub)
		.setIssuedAt()
		.setExpirationTime(`${ttlSeconds}s`)
		.sign(config.jwtSecret);

export async function verifyEndUserToken(
	token: string,
): Promise<EndUserClaims> {
	const { payload } = await jwtVerify(token, config.jwtSecret, {
		algorithms: ["HS256"],
		audience: INBOX_AUDIENCE,
	});
	const { sub, org, project } = payload;
	if (
		typeof sub !== "string" ||
		typeof org !== "string" ||
		typeof project !== "string"
	) {
		throw new Error("bad claims");
	}
	return { sub, org, project };
}

const OAUTH_STATE_AUDIENCE = "oauth_state";

export interface OAuthStateClaims {
	provider: "google" | "github";
	redirectUri: string;
	callbackUrl: string;
}

export const signOAuthState = (c: OAuthStateClaims) =>
	new SignJWT({
		provider: c.provider,
		redirectUri: c.redirectUri,
		callbackUrl: c.callbackUrl,
	})
		.setProtectedHeader({ alg: "HS256" })
		.setAudience(OAUTH_STATE_AUDIENCE)
		.setJti(randomUUID())
		.setIssuedAt()
		.setExpirationTime("10m")
		.sign(config.jwtSecret);

export async function verifyOAuthState(
	token: string,
): Promise<OAuthStateClaims> {
	const { payload } = await jwtVerify(token, config.jwtSecret, {
		algorithms: ["HS256"],
		audience: OAUTH_STATE_AUDIENCE,
	});
	const { provider, redirectUri, callbackUrl } = payload;
	if (
		(provider !== "google" && provider !== "github") ||
		typeof redirectUri !== "string" ||
		typeof callbackUrl !== "string"
	) {
		throw new Error("bad oauth state");
	}
	return { provider, redirectUri, callbackUrl };
}

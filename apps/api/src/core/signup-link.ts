import { jwtVerify, SignJWT } from "jose";
import { config } from "./config.js";

const SIGNUP_AUDIENCE = "signup";
export const SIGNUP_LINK_HOURS = 24;

export interface PendingSignup {
	email: string;
	name: string;
}

/**
 * Holds the whole signup, so nothing is stored until the address is proven.
 * It works once because a second use finds the email taken.
 */
export const signSignupToken = (s: PendingSignup) =>
	new SignJWT({ email: s.email, name: s.name })
		.setProtectedHeader({ alg: "HS256" })
		.setAudience(SIGNUP_AUDIENCE)
		.setIssuedAt()
		.setExpirationTime(`${SIGNUP_LINK_HOURS}h`)
		.sign(config.jwtSecret);

export async function verifySignupToken(token: string): Promise<PendingSignup> {
	const { payload } = await jwtVerify(token, config.jwtSecret, {
		algorithms: ["HS256"],
		audience: SIGNUP_AUDIENCE,
	});
	const { email, name } = payload;
	if (typeof email !== "string" || typeof name !== "string")
		throw new Error("bad claims");
	return { email, name };
}

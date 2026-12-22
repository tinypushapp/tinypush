import { createHmac } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { config } from "./config.js";

const PASSWORD_RESET_AUDIENCE = "password_reset";
export const PASSWORD_RESET_MINUTES = 30;

interface PasswordResetUser {
	id: string;
	/** Null for accounts that have only signed in with Google or GitHub. */
	passwordHash: string | null;
}

/**
 * Ties a reset token to the password it replaces. Once the password changes
 * the fingerprint no longer matches, so tokens work once without being stored.
 */
const passwordFingerprint = (u: PasswordResetUser) =>
	createHmac("sha256", config.jwtSecret)
		.update(`${PASSWORD_RESET_AUDIENCE}:${u.id}:${u.passwordHash ?? ""}`)
		.digest("base64url");

export const signPasswordResetToken = (u: PasswordResetUser) =>
	new SignJWT({ fp: passwordFingerprint(u) })
		.setProtectedHeader({ alg: "HS256" })
		.setAudience(PASSWORD_RESET_AUDIENCE)
		.setSubject(u.id)
		.setIssuedAt()
		.setExpirationTime(`${PASSWORD_RESET_MINUTES}m`)
		.sign(config.jwtSecret);

/** Checks signature and expiry. Compare the user with `matchesPassword` next. */
export async function verifyPasswordResetToken(token: string) {
	const { payload } = await jwtVerify(token, config.jwtSecret, {
		algorithms: ["HS256"],
		audience: PASSWORD_RESET_AUDIENCE,
	});
	const { sub, fp } = payload;
	if (typeof sub !== "string" || typeof fp !== "string")
		throw new Error("bad claims");
	return {
		userId: sub,
		matchesPassword: (u: PasswordResetUser) => passwordFingerprint(u) === fp,
	};
}

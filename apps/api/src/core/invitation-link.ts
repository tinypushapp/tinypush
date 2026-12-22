import { jwtVerify, SignJWT } from "jose";
import { config } from "./config.js";

const INVITATION_AUDIENCE = "invitation";
export const INVITATION_DAYS = 7;

/**
 * Only ever emailed, never shown to the inviter: holding it proves the invited
 * address is yours. It works while its row in `invitations` exists.
 */
export const signInvitationToken = (invitationId: string) =>
	new SignJWT({ invitation: invitationId })
		.setProtectedHeader({ alg: "HS256" })
		.setAudience(INVITATION_AUDIENCE)
		.setIssuedAt()
		.setExpirationTime(`${INVITATION_DAYS}d`)
		.sign(config.jwtSecret);

/** The invitation's id. Throws if the token is invalid or expired. */
export async function verifyInvitationToken(token: string): Promise<string> {
	const { payload } = await jwtVerify(token, config.jwtSecret, {
		algorithms: ["HS256"],
		audience: INVITATION_AUDIENCE,
	});
	if (typeof payload.invitation !== "string") throw new Error("bad claims");
	return payload.invitation;
}

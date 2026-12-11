import { config } from "../../../core/config.js";
import { HttpError } from "../../http/errors.js";

const SITEVERIFY_URL =
	"https://challenges.cloudflare.com/turnstile/v0/siteverify";

/**
 * Checks a Cloudflare Turnstile token. A no-op when TURNSTILE_SECRET_KEY is
 * unset (tests, local dev without a key). Tokens are single-use.
 */
export async function verifyTurnstile(
	token: string | undefined,
	remoteIp: string,
): Promise<void> {
	const secret = config.turnstileSecretKey;
	if (!secret) return;
	if (!token) throw new HttpError(400, "captcha_required");

	let outcome: { success: boolean; "error-codes"?: string[] };
	try {
		const res = await fetch(SITEVERIFY_URL, {
			method: "POST",
			body: new URLSearchParams({
				secret,
				response: token,
				remoteip: remoteIp,
			}),
			signal: AbortSignal.timeout(5000),
		});
		outcome = (await res.json()) as typeof outcome;
	} catch (err) {
		console.error("turnstile siteverify unreachable", err);
		throw new HttpError(503, "captcha_unavailable");
	}
	if (!outcome.success) {
		// Misconfiguration on our side, not a bot: make it visible in alerts.
		if (outcome["error-codes"]?.includes("invalid-input-secret")) {
			console.error("turnstile rejected TURNSTILE_SECRET_KEY");
		}
		throw new HttpError(400, "captcha_failed");
	}
}

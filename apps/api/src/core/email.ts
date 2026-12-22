import { config } from "./config.js";

const RESEND_URL = "https://api.resend.com/emails";

export interface Email {
	to: string;
	subject: string;
	text: string;
	html: string;
}

export const isEmailConfigured = () => !!config.email;

/** Sends one email through Resend. Throws on failure, so the job is retried. */
export async function sendEmail(email: Email): Promise<void> {
	if (!config.email) throw new Error("email is not configured");
	const res = await fetch(RESEND_URL, {
		method: "POST",
		headers: {
			authorization: `Bearer ${config.email.resendApiKey}`,
			"content-type": "application/json",
			// Resend answers 403 to requests without one.
			"user-agent": "tinypush",
		},
		body: JSON.stringify({ from: config.email.from, ...email }),
		signal: AbortSignal.timeout(10_000),
	});
	if (!res.ok) {
		const detail = (await res.text()).slice(0, 300);
		throw new Error(`resend answered ${res.status}: ${detail}`);
	}
}

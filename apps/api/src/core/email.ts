import { config } from "./config.js";

const RESEND_URL = "https://api.resend.com/emails";

export interface Email {
	to: string;
	subject: string;
	text: string;
	html: string;
}

interface LinkEmail {
	to: string;
	subject: string;
	intro: string;
	button: string;
	link: string;
	note: string;
}

const escapeHtml = (s: string) =>
	s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * One sentence, one button. Never put text a visitor typed (such as a name) in
 * here: the forms accept any address, so that would let strangers send their
 * own words from our domain.
 */
export const sendLinkEmail = (m: LinkEmail) =>
	sendEmail({
		to: m.to,
		subject: m.subject,
		text: `${m.intro}\n\n${m.link}\n\n${m.note}\n`,
		html: `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.5;color:#1a1a1a;max-width:480px"><p>${escapeHtml(m.intro)}</p><p><a href="${m.link}" style="display:inline-block;padding:10px 18px;border-radius:8px;background:#1a1a1a;color:#ffffff;text-decoration:none">${m.button}</a></p><p style="color:#666666;font-size:13px">${escapeHtml(m.note)}</p></div>`,
	});

/** Throws on failure, so the job is retried. */
type EmailProvider = (email: Email) => Promise<void>;

/**
 * Used when Resend isn't set up: writes the email to the worker's log, so
 * sign-up and password resets work locally and on small self-hosted servers.
 * The log then holds working links. They expire, and errors sent to Discord
 * never include them, but don't leave a public server on this.
 */
const logEmail: EmailProvider = async (email) => {
	console.log(
		`email: not sent, only logged (set RESEND_API_KEY, EMAIL_FROM and APP_URL to send)\n  to: ${email.to}\n  subject: ${email.subject}\n\n${email.text}`,
	);
};

const sendWithResend =
	({ resendApiKey, from }: NonNullable<typeof config.email>): EmailProvider =>
	async (email) => {
		const res = await fetch(RESEND_URL, {
			method: "POST",
			headers: {
				authorization: `Bearer ${resendApiKey}`,
				"content-type": "application/json",
				// Resend answers 403 to requests without one.
				"user-agent": "tinypush",
			},
			body: JSON.stringify({ from, ...email }),
			signal: AbortSignal.timeout(10_000),
		});
		if (!res.ok) {
			const detail = (await res.text()).slice(0, 300);
			throw new Error(`resend answered ${res.status}: ${detail}`);
		}
	};

export const sendEmail: EmailProvider = (email) =>
	(config.email ? sendWithResend(config.email) : logEmail)(email);

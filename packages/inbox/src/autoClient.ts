import { createTinyPush, type TinyPush } from "@tinypush/js";

/** Attributes that let the element build its own client, with no script needed. */
export const CLIENT_ATTRIBUTES = ["api-url", "token-url", "token", "user-id"];

/**
 * Fetches an end-user token from your backend. The response can be the token
 * as plain text or the JSON from POST /v1/end-user-tokens ({ token, ... }).
 * Sent as a POST with cookies, so your endpoint knows who is signed in.
 */
export async function fetchToken(url: string): Promise<string> {
	// POST, like the token endpoint in the docs, and never cached.
	const res = await fetch(url, { method: "POST", credentials: "include" });
	if (!res.ok)
		throw new Error(`TinyPush: token-url answered ${res.status} (${url})`);
	const text = (await res.text()).trim();
	if (!text.startsWith("{")) return text;
	const { token } = JSON.parse(text) as { token?: unknown };
	if (typeof token !== "string")
		throw new Error(`TinyPush: token-url returned JSON without "token"`);
	return token;
}

/** A client from the element's attributes, or null if `api-url` is not set. */
export function clientFromAttributes(el: HTMLElement): TinyPush | null {
	const apiUrl = el.getAttribute("api-url");
	if (!apiUrl) return null;
	const tokenUrl = el.getAttribute("token-url");
	try {
		return createTinyPush({
			apiUrl,
			token: el.getAttribute("token") ?? undefined,
			getToken: tokenUrl ? () => fetchToken(tokenUrl) : undefined,
			userId: el.getAttribute("user-id") ?? undefined,
		});
	} catch (error) {
		// Misconfiguration, e.g. neither token nor token-url: say so, render nothing.
		console.error(error);
		return null;
	}
}

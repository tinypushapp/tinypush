import type { TinyPushConfig, TokenResult } from "./types";

/** getToken may return the token or the token endpoint's JSON. */
function tokenOf(result: TokenResult): string {
	const token = typeof result === "string" ? result : result?.token;
	if (typeof token !== "string" || !token)
		throw new Error(
			"TinyPush: getToken must return a token or { token } (the JSON from POST /v1/end-user-tokens)",
		);
	return token;
}

export class TinyPushError extends Error {
	constructor(
		readonly status: number,
		readonly code: string,
	) {
		super(`TinyPush request failed: ${code} (${status})`);
		this.name = "TinyPushError";
	}
}

export type Http = ReturnType<typeof createHttp>;

export function createHttp(config: TinyPushConfig) {
	if (!config.apiUrl) throw new Error("TinyPush: `apiUrl` is required");
	if (!config.token && !config.getToken)
		throw new Error("TinyPush: pass `token` or `getToken`");

	const baseUrl = config.apiUrl.replace(/\/+$/, "");
	let token = config.token;
	let pending: Promise<string> | null = null;

	/** Current token; `renew` asks getToken for a new one (deduplicated across callers). */
	async function getToken(renew = false): Promise<string> {
		if (token && !renew) return token;
		if (!config.getToken) {
			if (token) return token;
			throw new TinyPushError(401, "no_token");
		}
		pending ??= Promise.resolve(config.getToken())
			.then(tokenOf)
			.finally(() => {
				pending = null;
			});
		token = await pending;
		return token;
	}

	async function send(
		method: string,
		path: string,
		body: unknown,
		tok: string,
	) {
		return fetch(baseUrl + path, {
			method,
			headers: {
				Authorization: `Bearer ${tok}`,
				...(body === undefined ? {} : { "Content-Type": "application/json" }),
			},
			body: body === undefined ? undefined : JSON.stringify(body),
		});
	}

	async function request<T>(
		method: string,
		path: string,
		body?: unknown,
	): Promise<T> {
		let res = await send(method, path, body, await getToken());
		if (res.status === 401 && config.getToken)
			res = await send(method, path, body, await getToken(true));
		if (!res.ok) {
			const err = (await res.json().catch(() => null)) as {
				error?: string;
			} | null;
			throw new TinyPushError(res.status, err?.error ?? "request_failed");
		}
		return (res.status === 204 ? undefined : await res.json()) as T;
	}

	return { baseUrl, getToken, request };
}

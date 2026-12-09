import { configure, createEndUserToken } from "@tinypush/sdk";
import { loadSession, type Session, saveSession } from "./session.ts";

configure({
	baseUrl: import.meta.env.VITE_API_URL ?? "",
	token: () => loadSession()?.token,
	apiKey: () => loadSession()?.apiKey,
});

export class ApiError extends Error {
	constructor(
		public status: number,
		public code: string,
	) {
		super(code);
	}
}

interface Result<T> {
	data?: T;
	error?: unknown;
	response?: Response;
}

export async function unwrap<T>(promise: Promise<Result<T>>): Promise<T> {
	const { data, error, response } = await promise;
	if (error !== undefined || !response?.ok) {
		const code =
			(error as { error?: string } | undefined)?.error ?? "request_failed";
		throw new ApiError(response?.status ?? 0, code);
	}
	return data as T;
}

/** Stands in for your backend: trades the API key for an end-user token. */
export async function connect(
	apiKey: string,
	userId: string,
): Promise<Session> {
	const { token } = await unwrap(
		createEndUserToken({
			body: { userId },
			auth: apiKey,
			headers: { "X-API-Key": apiKey },
		}),
	);
	const session = { apiKey, userId, token };
	saveSession(session);
	return session;
}

/** Re-issues the token when it expires (401), then retries once. */
export async function withFreshToken<T>(call: () => Promise<T>): Promise<T> {
	try {
		return await call();
	} catch (e) {
		const s = loadSession();
		if (!(e instanceof ApiError && e.status === 401 && s)) throw e;
		await connect(s.apiKey, s.userId);
		return call();
	}
}

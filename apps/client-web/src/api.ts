// Stands in for YOUR backend. In a real app these calls hold the project API
// key on the server; the browser only ever sees end-user tokens. Everything
// the end user's browser does goes through @tinypush/js and @tinypush/react.
import {
	broadcastNotification,
	configure,
	createEndUserToken,
	sendNotification,
} from "@tinypush/sdk";
import { loadSession, type Session, saveSession } from "./session.ts";

export const API_URL = import.meta.env.VITE_API_URL ?? location.origin;

configure({
	baseUrl: import.meta.env.VITE_API_URL ?? "",
	apiKey: () => loadSession()?.apiKey,
});

interface Result<T> {
	data?: T;
	error?: unknown;
	response?: Response;
}

async function unwrap<T>(promise: Promise<Result<T>>): Promise<T> {
	const { data, error, response } = await promise;
	if (error !== undefined || !response?.ok) {
		const code =
			(error as { error?: string } | undefined)?.error ?? "request_failed";
		throw new Error(`${code} (${response?.status ?? "network error"})`);
	}
	return data as T;
}

/** Your token endpoint: trades the API key for an end-user token. */
export async function issueToken(
	apiKey: string,
	userId: string,
): Promise<string> {
	const { token } = await unwrap(
		createEndUserToken({
			body: { userId },
			auth: apiKey,
			headers: { "X-API-Key": apiKey },
		}),
	);
	return token;
}

/** Checks the key by issuing a first token, then remembers the session. */
export async function connect(
	apiKey: string,
	userId: string,
): Promise<Session> {
	await issueToken(apiKey, userId);
	const session = { apiKey, userId };
	saveSession(session);
	return session;
}

export interface TestNotification {
	userId: string;
	title: string;
	body: string;
	category: string;
	url: string;
}

/** Your backend sending a notification (POST /v1/notifications). */
export function sendTest(n: TestNotification) {
	return unwrap(
		sendNotification({
			body: {
				userIds: [n.userId],
				payload: {
					title: n.title,
					...(n.body && { body: n.body }),
					...(n.url && { url: n.url }),
				},
				...(n.category && { category: n.category }),
				webPush: true,
			},
		}),
	);
}

/** Your backend sending a toast to everyone online (nothing is stored). */
export function broadcastToast(title: string, body: string) {
	return unwrap(
		broadcastNotification({
			body: { payload: { title, ...(body && { body }) } },
		}),
	);
}

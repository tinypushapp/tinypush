export interface TinyPushConfig {
	/**
	 * API origin, e.g. "https://api.tinypush.app". Required; there is no default.
	 * A relative URL such as "/" means this site (behind a proxy).
	 */
	apiUrl: string;
	/** End-user token issued by your backend (POST /v1/end-user-tokens). */
	token?: string;
	/**
	 * Returns a fresh end-user token. Called when no `token` is given, and again
	 * whenever the API answers 401, so expired tokens are renewed transparently.
	 * It may return the token itself or the JSON from POST /v1/end-user-tokens.
	 */
	getToken?: () => TokenResult | Promise<TokenResult>;
	/**
	 * Scopes the live connection shared between tabs. Pass your user id when one
	 * browser can be signed in as different users.
	 */
	userId?: string;
	/** URL of your service worker file, e.g. "/tinypush-sw.js". Needed for web push only. */
	serviceWorkerUrl?: string;
}

/** A token, or the response of POST /v1/end-user-tokens ({ token, expiresAt }). */
export type TokenResult = string | { token: string };

/**
 * The payload shape the prebuilt inbox and service worker render. Payloads are
 * whatever JSON you send; for your own shape, use createTinyPush<YourPayload>().
 * Nothing checks these types at runtime, so send them as strings.
 */
export interface NotificationPayload {
	title?: string;
	body?: string;
	/** Opened on click; http(s) only. */
	url?: string;
	[key: string]: unknown;
}

export interface InboxItem<P = NotificationPayload> {
	id: string;
	category: string | null;
	payload: P;
	metadata: unknown;
	createdAt: string;
	seenAt: string | null;
	readAt: string | null;
	archivedAt: string | null;
}

/**
 * A broadcast to everyone connected. It is not in the inbox: show it now
 * or never, and don't pass its id to the inbox methods.
 */
export interface Toast<P = NotificationPayload> {
	id: string;
	category: string | null;
	payload: P;
	metadata: unknown;
	createdAt: string;
}

export interface InboxPage<P = NotificationPayload> {
	data: InboxItem<P>[];
	nextCursor: string | null;
}

export interface InboxCounts {
	unread: number;
	unseen: number;
}

export type InboxStatus = "inbox" | "unread" | "archived";

export interface ListOptions {
	cursor?: string;
	limit?: number;
	status?: InboxStatus;
	category?: string;
}

export interface ItemUpdate {
	seen?: boolean;
	read?: boolean;
	archived?: boolean;
}

export type MarkAllAction = "seen" | "read" | "archived";

export type ConnectionStatus = "idle" | "connecting" | "live" | "reconnecting";

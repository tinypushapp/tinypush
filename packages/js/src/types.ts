export interface TinyPushConfig {
	/** API origin, e.g. "https://api.example.com". Required; there is no default. */
	apiUrl: string;
	/** End-user token issued by your backend (POST /v1/end-user-tokens). */
	token?: string;
	/**
	 * Returns a fresh end-user token. Called when no `token` is given, and again
	 * whenever the API answers 401, so expired tokens are renewed transparently.
	 */
	getToken?: () => string | Promise<string>;
	/**
	 * Scopes the live connection shared between tabs. Pass your user id when one
	 * browser can be signed in as different users.
	 */
	userId?: string;
	/** URL of your service worker file, e.g. "/tinypush-sw.js". Needed for web push only. */
	serviceWorkerUrl?: string;
}

export interface InboxItem {
	id: string;
	category: string | null;
	payload: unknown;
	metadata: unknown;
	createdAt: string;
	seenAt: string | null;
	readAt: string | null;
	archivedAt: string | null;
}

export interface InboxPage {
	data: InboxItem[];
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

export interface TinyPushConfig {
	/** Your project's API key (`tp_...`). Defaults to `TINYPUSH_API_KEY`. */
	apiKey?: string | undefined;
	/** Defaults to `TINYPUSH_API_URL`, then `https://api.tinypush.app`. */
	apiUrl?: string | undefined;
	/** Milliseconds before one attempt is given up. Default 10,000. */
	timeoutMs?: number | undefined;
}

export interface Payload {
	/** Shown by the prebuilt inbox and by web push. */
	title?: string;
	body?: string;
	/** Opened when the notification is clicked. */
	url?: string;
	[key: string]: unknown;
}

export interface BroadcastInput {
	/** Stored as-is and passed to your UI. */
	payload: Payload;
	/** A label such as `mention` or `order`, for filtering and stats. */
	category?: string | undefined;
	/** Context for you, returned with the notification. */
	metadata?: Record<string, unknown> | undefined;
}

export interface SendInput extends BroadcastInput {
	/** Your own user ids, 1 to 1,000. */
	userIds: string[];
	/** Also deliver as web push to subscribed browsers. Off by default. */
	webPush?: boolean | undefined;
}

export interface SendOptions {
	/**
	 * A repeat with the same key returns the first response instead of notifying
	 * again. With a key, network and server errors are retried for you.
	 */
	idempotencyKey?: string | undefined;
}

export interface SendResult {
	data: { id: string; userId: string }[];
	webPush?: { requested: boolean; subscriptions: number };
}

export interface BroadcastResult {
	/** Approximately how many users were connected. */
	recipients: number;
}

export interface UserToken {
	token: string;
	expiresAt: string;
}

export interface TokenOptions {
	/** Seconds until the token expires, 60 to 86,400. Default 3,600. */
	expiresIn?: number | undefined;
}

type MaybePromise<T> = T | Promise<T>;

/** The signed-in user's id, or nothing if nobody is signed in. */
export type GetUserId<Req> = (
	req: Req,
) => MaybePromise<string | number | null | undefined>;

/** The parts of an Express response the token handler uses. */
export interface ExpressResponse {
	status(code: number): ExpressResponse;
	set(name: string, value: string): unknown;
	json(body: unknown): unknown;
}

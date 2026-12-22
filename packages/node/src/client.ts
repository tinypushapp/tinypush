import type {
	BroadcastInput,
	BroadcastResult,
	ExpressResponse,
	GetUserId,
	SendInput,
	SendOptions,
	SendResult,
	TinyPushConfig,
	TokenOptions,
	UserToken,
} from "./types.js";

const DEFAULT_API_URL = "https://api.tinypush.app";
const RETRY_DELAYS_MS = [300, 1_000];

export class TinyPushError extends Error {
	override name = "TinyPushError";
	constructor(
		/** HTTP status, or 0 if no response arrived. */
		readonly status: number,
		/** The API's error code, e.g. `validation_error`. */
		readonly code: string,
		/** Which fields were refused, for `validation_error`. */
		readonly issues?: unknown,
		options?: ErrorOptions,
	) {
		super(`tinypush request failed: ${code} (${status})`, options);
	}
}

const env = (name: string): string | undefined =>
	(
		globalThis as {
			process?: { env?: Record<string, string | undefined> };
		}
	).process?.env?.[name];

export type TinyPush = ReturnType<typeof createTinyPush>;

/** Server-side client. Keep it, and the API key, out of browser code. */
export function createTinyPush(config: TinyPushConfig = {}) {
	if ("document" in globalThis)
		throw new Error(
			"TinyPush: @tinypush/node holds your API key and must not run in a browser. Use @tinypush/js there.",
		);
	const apiKey = config.apiKey ?? env("TINYPUSH_API_KEY");
	if (!apiKey)
		throw new Error("TinyPush: pass `apiKey` or set TINYPUSH_API_KEY");
	const baseUrl = (
		config.apiUrl ??
		env("TINYPUSH_API_URL") ??
		DEFAULT_API_URL
	).replace(/\/+$/, "");
	const timeoutMs = config.timeoutMs ?? 10_000;

	async function attempt<T>(
		path: string,
		body: unknown,
		headers: Record<string, string>,
	): Promise<T> {
		let res: Response;
		try {
			res = await fetch(baseUrl + path, {
				method: "POST",
				headers: {
					"content-type": "application/json",
					"x-api-key": apiKey as string,
					...headers,
				},
				body: JSON.stringify(body),
				signal: AbortSignal.timeout(timeoutMs),
			});
		} catch (cause) {
			throw new TinyPushError(0, "network_error", undefined, { cause });
		}
		if (!res.ok) {
			const error = (await res.json().catch(() => null)) as {
				error?: string;
				issues?: unknown;
			} | null;
			throw new TinyPushError(
				res.status,
				error?.error ?? "request_failed",
				error?.issues,
			);
		}
		return (await res.json()) as T;
	}

	/** Retries only when `isRepeatable`, so a lost response can't notify twice. */
	async function post<T>(
		path: string,
		body: unknown,
		isRepeatable: boolean,
		headers: Record<string, string> = {},
	): Promise<T> {
		for (let tries = 0; ; tries++) {
			try {
				return await attempt<T>(path, body, headers);
			} catch (error) {
				const delay = RETRY_DELAYS_MS[tries];
				const isTemporary =
					error instanceof TinyPushError &&
					(error.status === 0 || error.status >= 500);
				if (!isRepeatable || !isTemporary || delay === undefined) throw error;
				await new Promise((resolve) => setTimeout(resolve, delay));
			}
		}
	}

	const postOnce = <T>(path: string, body: unknown, options: SendOptions) =>
		post<T>(
			path,
			body,
			!!options.idempotencyKey,
			options.idempotencyKey
				? { "idempotency-key": options.idempotencyKey }
				: {},
		);

	const createUserToken = (
		userId: string | number,
		options: TokenOptions = {},
	) =>
		post<UserToken>(
			"/v1/end-user-tokens",
			{ userId: String(userId), expiresIn: options.expiresIn },
			true,
		);

	/** Status and body for the browser. API errors are thrown, never passed on. */
	async function tokenFor(
		userId: string | number | null | undefined,
		options: TokenOptions,
	): Promise<{ status: number; body: UserToken | { error: string } }> {
		if (userId === null || userId === undefined || userId === "")
			return { status: 401, body: { error: "unauthenticated" } };
		return { status: 200, body: await createUserToken(userId, options) };
	}

	return {
		/** Sends a notification to up to 1,000 of your users. */
		send: (input: SendInput, options: SendOptions = {}) =>
			postOnce<SendResult>("/v1/notifications", input, options),

		/** Shows a live toast to everyone connected. Nothing is stored. */
		broadcast: (input: BroadcastInput, options: SendOptions = {}) =>
			postOnce<BroadcastResult>("/v1/notifications/broadcast", input, options),

		/** Issues a short-lived inbox token for one of your users. */
		createUserToken,

		/**
		 * Token endpoint for frameworks built on web `Request` and `Response`:
		 * Next.js route handlers, Remix, Hono and others.
		 */
		tokenHandler:
			<Req = Request>(getUserId: GetUserId<Req>, options: TokenOptions = {}) =>
			async (req: Req): Promise<Response> => {
				const { status, body } = await tokenFor(await getUserId(req), options);
				return Response.json(body, {
					status,
					headers: { "cache-control": "no-store" },
				});
			},

		/** Token endpoint for Express. Errors go to your error handler. */
		expressTokenHandler:
			<Req>(getUserId: GetUserId<Req>, options: TokenOptions = {}) =>
			async (
				req: Req,
				res: ExpressResponse,
				next: (error?: unknown) => void,
			): Promise<void> => {
				try {
					const { status, body } = await tokenFor(
						await getUserId(req),
						options,
					);
					res.set("cache-control", "no-store");
					res.status(status).json(body);
				} catch (error) {
					next(error);
				}
			},
	};
}

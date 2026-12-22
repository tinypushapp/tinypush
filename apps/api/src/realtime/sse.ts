import type { Request, Response } from "express";

export interface SseMessage {
	event: string;
	data: unknown;
	/** Sets the client's Last-Event-ID, used to catch up after a reconnect. */
	id?: string;
}

export interface SseConnection {
	send(message: SseMessage): void;
	close(): void;
	/** Runs when the client disconnects or the server closes the stream. */
	onClose(fn: () => void): void;
}

export interface SseOptions {
	/** Comment line sent this often so proxies keep the connection open. */
	heartbeatMs?: number;
	/** Reconnect delay the browser should use (randomized if omitted). */
	retryMs?: number;
	/**
	 * Close the stream after this long so long-lived clients reconnect and
	 * rebalance across instances. Set to 0 to disable.
	 */
	maxAgeMs?: number;
}

const DEFAULT_HEARTBEAT_MS = 15_000;
const DEFAULT_RETRY_MIN_MS = 3_000;
const DEFAULT_RETRY_MAX_MS = 20_000;
const DEFAULT_MAX_AGE_MIN_MS = 4 * 60 * 60 * 1000;
const DEFAULT_MAX_AGE_MAX_MS = 6 * 60 * 60 * 1000;

/** Picks an integer in [min, max] uniformly. */
export function randomBetween(
	min: number,
	max: number,
	random = Math.random,
): number {
	return min + Math.floor(random() * (max - min + 1));
}

/**
 * Computes a jittered `retry:` delay so a server restart doesn't cause every
 * client to reconnect at the exact same millisecond. Scales spread with load.
 */
export function sseRetryMs(
	activeConnections: number,
	random = Math.random,
): number {
	const maxMs = Math.min(30_000, 10_000 + Math.max(0, activeConnections) * 2);
	return randomBetween(
		DEFAULT_RETRY_MIN_MS,
		Math.max(DEFAULT_RETRY_MIN_MS, maxMs),
		random,
	);
}

/** Turns a response into a Server-Sent Events stream. */
export function openSse(
	req: Request,
	res: Response,
	{
		heartbeatMs = randomBetween(
			Math.round(DEFAULT_HEARTBEAT_MS * 0.9),
			Math.round(DEFAULT_HEARTBEAT_MS * 1.1),
		),
		retryMs = randomBetween(DEFAULT_RETRY_MIN_MS, DEFAULT_RETRY_MAX_MS),
		maxAgeMs = randomBetween(DEFAULT_MAX_AGE_MIN_MS, DEFAULT_MAX_AGE_MAX_MS),
	}: SseOptions = {},
) {
	res.writeHead(200, {
		"Content-Type": "text/event-stream; charset=utf-8",
		"Cache-Control": "no-cache, no-transform",
		Connection: "keep-alive",
		"X-Accel-Buffering": "no", // nginx: don't buffer the stream
	});
	res.write(`retry: ${retryMs}\n\n`);

	const closers: (() => void)[] = [];
	let closed = false;
	const heartbeat = setInterval(() => res.write(": ping\n\n"), heartbeatMs);
	const maxAgeTimer =
		maxAgeMs > 0
			? setTimeout(() => {
					shutdown();
					res.end();
				}, maxAgeMs)
			: undefined;

	const shutdown = () => {
		if (closed) return;
		closed = true;
		clearInterval(heartbeat);
		if (maxAgeTimer) clearTimeout(maxAgeTimer);
		for (const fn of closers) fn();
	};
	req.on("close", shutdown);

	const connection: SseConnection = {
		send({ event, data, id }) {
			if (closed) return;
			// A blank line ends the event. JSON.stringify never emits raw newlines.
			res.write(
				`${id ? `id: ${id}\n` : ""}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`,
			);
		},
		close() {
			shutdown();
			res.end();
		},
		onClose(fn) {
			if (closed) fn();
			else closers.push(fn);
		},
	};
	return connection;
}

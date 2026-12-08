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
	/** Reconnect delay the browser should use. */
	retryMs?: number;
}

/** Turns a response into a Server-Sent Events stream. */
export function openSse(
	req: Request,
	res: Response,
	{ heartbeatMs = 15_000, retryMs = 3_000 }: SseOptions = {},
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

	const shutdown = () => {
		if (closed) return;
		closed = true;
		clearInterval(heartbeat);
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

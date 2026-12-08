import type { AddressInfo } from "node:net";
import type { Express } from "express";

export interface SseEvent {
	event: string;
	data: unknown;
	id?: string | undefined;
}

/**
 * Minimal SSE client for tests: serves `app` on a random port, opens `path`
 * and parses events as they arrive. Always call `close()`.
 */
export async function openStream(
	app: Express,
	path: string,
	headers: Record<string, string> = {},
) {
	const server = app.listen(0);
	await new Promise((r) => server.once("listening", r));
	const { port } = server.address() as AddressInfo;
	const abort = new AbortController();
	const res = await fetch(`http://127.0.0.1:${port}${path}`, {
		headers,
		signal: abort.signal,
	});

	const events: SseEvent[] = [];
	const waiters: (() => void)[] = [];
	const decoder = new TextDecoder();
	let buffer = "";

	if (res.body) {
		(async () => {
			try {
				for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
					buffer += decoder.decode(chunk, { stream: true });
					for (
						let i = buffer.indexOf("\n\n");
						i >= 0;
						i = buffer.indexOf("\n\n")
					) {
						const block = buffer.slice(0, i);
						buffer = buffer.slice(i + 2);
						const fields = Object.fromEntries(
							block
								.split("\n")
								.filter((l) => l && !l.startsWith(":"))
								.map((l) => [
									l.slice(0, l.indexOf(":")),
									l.slice(l.indexOf(":") + 1).trim(),
								]),
						);
						if (!fields.event) continue; // e.g. the initial `retry:` block
						events.push({
							event: fields.event,
							data: JSON.parse(fields.data ?? "null"),
							id: fields.id,
						});
						for (const w of waiters.splice(0)) w();
					}
				}
			} catch {
				// aborted by close()
			}
		})();
	}

	/** Resolves with the next event named `name` (events already received count, in order). */
	let cursor = 0;
	async function next(name: string, timeoutMs = 2000): Promise<SseEvent> {
		const deadline = Date.now() + timeoutMs;
		for (;;) {
			const found = events.slice(cursor).findIndex((e) => e.event === name);
			if (found >= 0) {
				cursor += found + 1;
				return events[cursor - 1] as SseEvent;
			}
			const left = deadline - Date.now();
			if (left <= 0)
				throw new Error(
					`timed out waiting for "${name}" (got: ${events.map((e) => e.event)})`,
				);
			await new Promise<void>((resolve) => {
				const t = setTimeout(resolve, left);
				waiters.push(() => {
					clearTimeout(t);
					resolve();
				});
			});
		}
	}

	async function close() {
		abort.abort();
		server.closeAllConnections();
		await new Promise((r) => server.close(r));
	}

	return {
		status: res.status,
		contentType: res.headers.get("content-type"),
		events,
		next,
		close,
	};
}

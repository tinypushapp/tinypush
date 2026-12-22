import type { Http } from "./http";
import type {
	ConnectionStatus,
	InboxCounts,
	InboxItem,
	NotificationPayload,
	Toast,
} from "./types";

export type StreamEvent =
	// The stream doesn't know the app's payload type; the client narrows it.
	| { type: "notification"; item: InboxItem<NotificationPayload> }
	| { type: "toast"; toast: Toast }
	| { type: "counts"; counts: InboxCounts }
	| { type: "status"; status: ConnectionStatus };

type Message = StreamEvent | { type: "sync" };

type Listener = (event: StreamEvent) => void;

const MAX_BACKOFF_MS = 30_000;
const SEEN_LIMIT = 500;

/**
 * One live connection per browser, shared by every tab.
 *
 * Tabs compete for a Web Lock; the holder (the leader) opens the EventSource
 * and relays events over a BroadcastChannel. When the leader tab closes, the
 * browser releases the lock and another tab takes over. Browsers without
 * Web Locks or BroadcastChannel fall back to one connection per tab.
 */
export function createStream(http: Http, scope: string) {
	const listeners = new Set<Listener>();
	const seen = new Set<string>();
	const name = `tinypush:${http.baseUrl}:${scope}`;
	const canShare =
		typeof BroadcastChannel !== "undefined" && "locks" in navigator;

	let status: ConnectionStatus = "idle";
	let lastCounts: InboxCounts | null = null;
	let channel: BroadcastChannel | null = null;
	let stopLeader: (() => void) | null = null;
	let abort: AbortController | null = null;

	function deliver(event: StreamEvent) {
		if (event.type === "notification") {
			if (seen.has(event.item.id)) return; // catch-up can overlap with live events
			seen.add(event.item.id);
			if (seen.size > SEEN_LIMIT)
				seen.delete(seen.values().next().value as string);
		}
		if (event.type === "counts") lastCounts = event.counts;
		if (event.type === "status") status = event.status;
		for (const l of listeners) l(event);
	}

	/** Leader only: deliver here and relay to the other tabs. */
	function emit(event: StreamEvent) {
		deliver(event);
		channel?.postMessage(event);
	}

	/** Opens the EventSource and keeps it open until the returned stop is called. */
	function connect(): () => void {
		let source: EventSource | null = null;
		let retry: ReturnType<typeof setTimeout> | undefined;
		let lastId: string | undefined;
		let attempt = 0;
		let stopped = false;

		const open = async (afterFailure: boolean) => {
			let token: string;
			try {
				// EventSource doesn't say why it failed. This request does: it renews
				// a refused token, and fails while the server is down, so an outage
				// doesn't send every client to the app's token endpoint.
				if (afterFailure) await http.request("GET", "/v1/inbox/count");
				token = await http.getToken();
			} catch {
				return schedule();
			}
			if (stopped) return;
			const url = new URL(`${http.baseUrl}/v1/inbox/stream`, location.href);
			url.searchParams.set("token", token);
			if (lastId) url.searchParams.set("since", lastId);

			source = new EventSource(url);
			source.onopen = () => {
				attempt = 0;
				emit({ type: "status", status: "live" });
			};
			source.addEventListener("counts", (e) => {
				emit({ type: "counts", counts: JSON.parse(e.data) });
			});
			source.addEventListener("notification", (e) => {
				lastId = e.lastEventId || lastId;
				emit({ type: "notification", item: JSON.parse(e.data) });
			});
			// No lastId update: toasts aren't stored, so there is nothing to catch up from.
			source.addEventListener("toast", (e) => {
				emit({ type: "toast", toast: JSON.parse(e.data) });
			});
			source.onerror = () => {
				emit({ type: "status", status: "reconnecting" });
				// CONNECTING: the browser retries on its own. CLOSED: it gave up
				// (an HTTP error: an expired token, or a proxy's 502), so reopen.
				if (source?.readyState === EventSource.CLOSED) schedule();
			};
		};

		const schedule = () => {
			source?.close();
			if (stopped) return;
			const backoff = Math.min(1000 * 2 ** attempt++, MAX_BACKOFF_MS);
			// Half to one and a half times that, so that clients that failed
			// together don't all come back together.
			const delay = backoff * (0.5 + Math.random());
			retry = setTimeout(() => open(true), delay);
		};

		emit({ type: "status", status: "connecting" });
		open(false);
		return () => {
			stopped = true;
			clearTimeout(retry);
			source?.close();
		};
	}

	function start() {
		if (!canShare) {
			stopLeader = connect();
			return;
		}
		channel = new BroadcastChannel(name);
		channel.onmessage = (e: MessageEvent<Message>) => {
			if (e.data.type === "sync") {
				// A new tab joined: if we lead, tell it what it missed.
				if (!stopLeader) return;
				channel?.postMessage({ type: "status", status });
				if (lastCounts)
					channel?.postMessage({ type: "counts", counts: lastCounts });
				return;
			}
			deliver(e.data);
		};
		channel.postMessage({ type: "sync" });
		deliver({ type: "status", status: "connecting" });

		const controller = new AbortController();
		abort = controller;
		navigator.locks
			.request(name, { signal: controller.signal }, () => {
				stopLeader = connect();
				// Hold the lock until stop() runs or the tab goes away.
				return new Promise<void>((resolve) => {
					controller.signal.addEventListener("abort", () => resolve());
				});
			})
			.catch(() => {
				// Aborted by stop(): nothing to do. Anything else (e.g. a
				// SecurityError in a sandboxed iframe): connect from this tab alone.
				if (!controller.signal.aborted && !stopLeader) stopLeader = connect();
			});
	}

	function stop() {
		stopLeader?.();
		stopLeader = null;
		abort?.abort();
		abort = null;
		channel?.close();
		channel = null;
		status = "idle";
	}

	return {
		/** Closes the connection now and drops every listener. */
		close() {
			listeners.clear();
			stop();
		},
		/** Starts the connection on the first listener and stops it after the last one leaves. */
		subscribe(listener: Listener): () => void {
			listeners.add(listener);
			if (listeners.size === 1) start();
			return () => {
				listeners.delete(listener);
				if (listeners.size === 0) stop();
			};
		},
		get status() {
			return status;
		},
		get counts() {
			return lastCounts;
		},
	};
}

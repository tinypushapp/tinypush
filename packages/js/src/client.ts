import { createHttp } from "./http";
import { createInboxList, type InboxList } from "./list";
import { createPush } from "./push";
import { createStream, type StreamEvent } from "./stream";
import type {
	ConnectionStatus,
	InboxCounts,
	InboxItem,
	InboxPage,
	ItemUpdate,
	ListOptions,
	MarkAllAction,
	TinyPushConfig,
} from "./types";

export type TinyPush = ReturnType<typeof createTinyPush>;

/**
 * Creates a TinyPush client. Nothing is preconfigured: pass your API URL and
 * a token (or a function that fetches one from your backend).
 *
 * ```ts
 * const tp = createTinyPush({
 *   apiUrl: "https://api.example.com",
 *   getToken: () => fetch("/my-backend/tinypush-token").then((r) => r.text()),
 * });
 * tp.onNotification((n) => console.log(n));
 * ```
 */
export function createTinyPush(config: TinyPushConfig) {
	const http = createHttp(config);
	const stream = createStream(http, config.userId ?? "default");
	const push = createPush(http, config.serviceWorkerUrl);

	const on =
		<T extends StreamEvent["type"]>(type: T) =>
		(handler: (event: Extract<StreamEvent, { type: T }>) => void) =>
			stream.subscribe((e) => {
				if (e.type === type) handler(e as Extract<StreamEvent, { type: T }>);
			});

	const onNotification = on("notification");
	const onCounts = on("counts");
	const onStatus = on("status");

	const inbox = {
		list(options: ListOptions = {}): Promise<InboxPage> {
			const q = new URLSearchParams();
			for (const [k, v] of Object.entries(options))
				if (v !== undefined) q.set(k, String(v));
			const qs = q.size ? `?${q}` : "";
			return http.request("GET", `/v1/inbox/notifications${qs}`);
		},
		counts(): Promise<InboxCounts> {
			return http.request("GET", "/v1/inbox/count");
		},
		update(id: string, changes: ItemUpdate): Promise<InboxItem> {
			return http.request(
				"PATCH",
				`/v1/inbox/notifications/${encodeURIComponent(id)}`,
				changes,
			);
		},
		markRead: (id: string) => inbox.update(id, { read: true }),
		markUnread: (id: string) => inbox.update(id, { read: false }),
		archive: (id: string) => inbox.update(id, { archived: true }),
		markAll(
			action: MarkAllAction,
			category?: string,
		): Promise<{ updated: number }> {
			return http.request("POST", "/v1/inbox/mark-all", { action, category });
		},
	};

	const onItem = (handler: (item: InboxItem) => void) =>
		onNotification((e) => handler(e.item));

	return {
		inbox: {
			...inbox,
			/** A live, paginated list for one filter, with optimistic updates. See InboxList. */
			createList: (options: ListOptions = {}): InboxList =>
				createInboxList({ ...inbox, onNotification: onItem }, options),
		},
		push,
		/** New notifications, live. Opens the shared connection while any handler is subscribed. */
		onNotification: onItem,
		/** Unread/unseen counts, pushed on connect and after every change. */
		onCounts: (handler: (counts: InboxCounts) => void) =>
			onCounts((e) => handler(e.counts)),
		/** Connection status of the live stream. */
		onStatus: (handler: (status: ConnectionStatus) => void) =>
			onStatus((e) => handler(e.status)),
		/** Latest status and counts seen on the live stream (null counts until the first event). */
		get status(): ConnectionStatus {
			return stream.status;
		},
		get counts(): InboxCounts | null {
			return stream.counts;
		},
	};
}

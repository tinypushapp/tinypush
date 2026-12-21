import { createHttp } from "./http";
import { createInboxList, type InboxList } from "./list";
import { createPush, pushUnsupportedReason } from "./push";
import { createStream, type StreamEvent } from "./stream";
import type {
	ConnectionStatus,
	InboxCounts,
	InboxItem,
	InboxPage,
	ItemUpdate,
	ListOptions,
	MarkAllAction,
	NotificationPayload,
	TinyPushConfig,
	Toast,
} from "./types";

/** A client from createTinyPush(); `P` is your notification payload type. */
export type TinyPush<P = NotificationPayload> = ReturnType<
	typeof createTinyPush<P>
>;

/**
 * Creates a TinyPush client. Nothing is preconfigured: pass your API URL and
 * a token (or a function that fetches one from your backend).
 *
 * ```ts
 * const tp = createTinyPush({
 *   apiUrl: "https://api.example.com",
 *   getToken: () => fetch("/my-backend/tinypush-token").then((r) => r.text()),
 * });
 * tp.onNotification((n) => console.log(n.payload.title));
 * ```
 *
 * Create one client per signed-in user. Pass your payload type for typed
 * items: `createTinyPush<{ title: string; orderId: string }>(config)`.
 */
export function createTinyPush<P = NotificationPayload>(
	config: TinyPushConfig,
) {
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
	const onToastEvent = on("toast");
	const onCountsEvent = on("counts");
	const onStatus = on("status");

	// One source of truth for counts: HTTP responses, live events and
	// optimistic updates all land here, and every consumer reads from here.
	let counts: InboxCounts | null = null;
	const countListeners = new Set<(counts: InboxCounts) => void>();
	const setCounts = (next: InboxCounts) => {
		if (next.unread === counts?.unread && next.unseen === counts?.unseen)
			return; // unchanged (several subscribers relay the same event)
		counts = next;
		for (const l of countListeners) l(next);
	};
	/** Optimistic: adjusts the counts locally until the server's next ones arrive. */
	const adjustCounts = (change: (c: InboxCounts) => InboxCounts) => {
		if (counts) {
			const c = change(counts);
			setCounts({
				unread: Math.max(0, c.unread),
				unseen: Math.max(0, c.unseen),
			});
		}
	};

	const inbox = {
		list(options: ListOptions = {}): Promise<InboxPage<P>> {
			const q = new URLSearchParams();
			for (const [k, v] of Object.entries(options))
				if (v !== undefined) q.set(k, String(v));
			const qs = q.size ? `?${q}` : "";
			return http.request("GET", `/v1/inbox/notifications${qs}`);
		},
		async counts(): Promise<InboxCounts> {
			const fresh = await http.request<InboxCounts>("GET", "/v1/inbox/count");
			setCounts(fresh);
			return fresh;
		},
		update(id: string, changes: ItemUpdate): Promise<InboxItem<P>> {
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

	// The live stream carries the same items the API lists, so the same type.
	const onItem = (handler: (item: InboxItem<P>) => void) =>
		onNotification((e) => handler(e.item as InboxItem<P>));

	// A browser subscribed to push earlier, maybe by another user: move its
	// subscription to this one. Nothing is sent if there is no subscription.
	if (config.serviceWorkerUrl && !pushUnsupportedReason())
		push.sync().catch(() => {});

	return {
		inbox: {
			...inbox,
			/** A live, paginated list for one filter, with optimistic updates. See InboxList. */
			createList: (options: ListOptions = {}): InboxList<P> =>
				createInboxList<P>(
					{
						...inbox,
						onNotification: onItem,
						adjustCounts,
						// After a failed change, ask the server instead of undoing the math.
						refreshCounts: () => {
							inbox.counts().catch(() => {});
						},
					},
					options,
				),
		},
		push,
		/** New notifications, live. Opens the shared connection while any handler is subscribed. */
		onNotification: onItem,
		/** Toasts (broadcasts to everyone connected), live only: never in the inbox or counts. */
		onToast: (handler: (toast: Toast<P>) => void) =>
			onToastEvent((e) => handler(e.toast as Toast<P>)),
		/**
		 * Unread/unseen counts: from the server (pushed on connect and after every
		 * change) and, optimistically, from changes made through an InboxList.
		 * Keeps the live connection open while subscribed.
		 */
		onCounts(handler: (counts: InboxCounts) => void): () => void {
			countListeners.add(handler);
			const stop = onCountsEvent((e) => setCounts(e.counts));
			return () => {
				countListeners.delete(handler);
				stop();
			};
		},
		/** Connection status of the live stream. */
		onStatus: (handler: (status: ConnectionStatus) => void) =>
			onStatus((e) => handler(e.status)),
		/**
		 * Closes the live connection and drops every handler, e.g. on sign-out.
		 * Optional when handlers unsubscribe themselves (as the React hooks do);
		 * subscribing again reopens it.
		 */
		close(): void {
			stream.close();
			countListeners.clear();
		},
		/** Latest status of the live stream. */
		get status(): ConnectionStatus {
			return stream.status;
		},
		/** Latest counts (null until loaded with inbox.counts() or the live stream). */
		get counts(): InboxCounts | null {
			return counts ?? stream.counts;
		},
	};
}

import type {
	InboxCounts,
	InboxItem,
	ItemUpdate,
	ListOptions,
	MarkAllAction,
	NotificationPayload,
	TinyPush,
} from "@tinypush/js";
// The same list logic the published client uses, so the demo behaves like it.
import { createInboxList } from "../../../../packages/js/src/list";

type Listener<T> = (value: T) => void;

function createEmitter<T>() {
	const listeners = new Set<Listener<T>>();
	return {
		emit: (value: T) => {
			for (const listener of listeners) listener(value);
		},
		on: (listener: Listener<T>) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
	};
}

/**
 * An in-memory stand-in for the tinypush API, for the homepage demo. Every
 * client from `createClient()` is one browser tab of the same user.
 */
export function createDemoInbox(seed: InboxItem[]) {
	let items = seed;
	let nextId = 1;
	const notifications = createEmitter<InboxItem>();
	const countChanges = createEmitter<InboxCounts>();

	const getCounts = (): InboxCounts => {
		const active = items.filter((i) => !i.archivedAt);
		return {
			unread: active.filter((i) => !i.readAt).length,
			unseen: active.filter((i) => !i.seenAt).length,
		};
	};

	const change = (matches: (i: InboxItem) => boolean, changes: ItemUpdate) => {
		const now = new Date().toISOString();
		const stamp = (on: boolean | undefined, current: string | null) =>
			on === undefined ? current : on ? (current ?? now) : null;
		items = items.map((i) =>
			matches(i)
				? {
						...i,
						readAt: stamp(changes.read, i.readAt),
						seenAt: stamp(
							changes.seen ?? (changes.read || undefined),
							i.seenAt,
						),
						archivedAt: stamp(changes.archived, i.archivedAt),
					}
				: i,
		);
		countChanges.emit(getCounts());
	};

	const list = async ({ status = "inbox" }: ListOptions) => ({
		data: items.filter((i) =>
			status === "archived"
				? i.archivedAt
				: !i.archivedAt && (status === "inbox" || !i.readAt),
		),
		nextCursor: null,
	});

	const createClient = () => {
		const client = {
			status: "live",
			get counts() {
				return getCounts();
			},
			inbox: {
				counts: async () => getCounts(),
				createList: (options: ListOptions = {}) =>
					createInboxList(
						{
							list,
							update: async (id: string, changes: ItemUpdate) =>
								change((i) => i.id === id, changes),
							markAll: async (action: MarkAllAction) =>
								change((i) => !i.archivedAt, { [action]: true }),
							onNotification: notifications.on,
						},
						options,
					),
			},
			onNotification: notifications.on,
			onCounts: countChanges.on,
			onStatus: () => () => {},
		};
		// Only the parts <tinypush-inbox> uses; nothing here opens a connection.
		return client as unknown as TinyPush;
	};

	const send = (payload: NotificationPayload) => {
		const item = createDemoItem(`demo-${nextId++}`, payload, 0);
		items = [item, ...items];
		notifications.emit(item);
		countChanges.emit(getCounts());
	};

	return { createClient, send, onNotification: notifications.on };
}

export function createDemoItem(
	id: string,
	payload: NotificationPayload,
	minutesAgo: number,
	isRead = false,
): InboxItem {
	const createdAt = new Date(Date.now() - minutesAgo * 60_000).toISOString();
	return {
		id,
		category: null,
		payload,
		metadata: {},
		createdAt,
		seenAt: isRead ? createdAt : null,
		readAt: isRead ? createdAt : null,
		archivedAt: null,
	};
}

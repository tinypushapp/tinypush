import type {
	InboxCounts,
	InboxItem,
	InboxPage,
	ItemUpdate,
	ListOptions,
	MarkAllAction,
	NotificationPayload,
} from "./types";

export interface InboxListState<P = NotificationPayload> {
	items: InboxItem<P>[];
	nextCursor: string | null;
	isLoading: boolean;
	isLoadingMore: boolean;
	error: unknown;
}

export interface InboxList<P = NotificationPayload> {
	getState(): InboxListState<P>;
	/** Calls `listener` after every change. Loads the first page and goes live on the first subscriber. */
	subscribe(listener: () => void): () => void;
	reload(): Promise<void>;
	loadMore(): Promise<void>;
	/** Optimistic: applied at once, rolled back (and `error` set) if the request fails. */
	update(id: string, changes: ItemUpdate): Promise<void>;
	markAll(action: MarkAllAction): Promise<void>;
}

interface Deps<P> {
	list(options: ListOptions): Promise<InboxPage<P>>;
	update(id: string, changes: ItemUpdate): Promise<unknown>;
	markAll(action: MarkAllAction, category?: string): Promise<unknown>;
	onNotification(handler: (item: InboxItem<P>) => void): () => void;
	/** Optional: optimistic count updates (the client's shared counts). */
	adjustCounts?(change: (counts: InboxCounts) => InboxCounts): void;
	refreshCounts?(): void;
}

const now = () => new Date().toISOString();

/** Applies an update locally, the way the server will. */
function apply<P>(item: InboxItem<P>, changes: ItemUpdate): InboxItem<P> {
	const stamp = (on: boolean | undefined, current: string | null) =>
		on === undefined ? current : on ? (current ?? now()) : null;
	return {
		...item,
		readAt: stamp(changes.read, item.readAt),
		seenAt: changes.read
			? (item.seenAt ?? now())
			: stamp(changes.seen, item.seenAt),
		archivedAt: stamp(changes.archived, item.archivedAt),
	};
}

/** What an item contributes to the counts (archived items count for neither, like the server). */
const weigh = <P>(i: InboxItem<P>): InboxCounts => ({
	unread: !i.readAt && !i.archivedAt ? 1 : 0,
	unseen: !i.seenAt && !i.archivedAt ? 1 : 0,
});

/** Whether an item belongs in a list filtered by `options`. */
function belongs<P>(item: InboxItem<P>, options: ListOptions): boolean {
	if (options.category && item.category !== options.category) return false;
	const status = options.status ?? "inbox";
	if (status === "archived") return !!item.archivedAt;
	if (item.archivedAt) return false;
	return status === "unread" ? !item.readAt : true;
}

/** A live, paginated view of the inbox for one filter. */
export function createInboxList<P>(
	deps: Deps<P>,
	options: ListOptions = {},
): InboxList<P> {
	const listeners = new Set<() => void>();
	let state: InboxListState<P> = {
		items: [],
		nextCursor: null,
		isLoading: true,
		isLoadingMore: false,
		error: null,
	};
	// Bumped on reload so responses to older requests are dropped.
	let generation = 0;
	let stopLive: (() => void) | null = null;

	const set = (next: Partial<InboxListState<P>>) => {
		state = { ...state, ...next };
		for (const l of listeners) l();
	};

	/**
	 * Applies `change` to the loaded items and the counts at once, then sends
	 * `request`. On failure the items roll back and the counts are re-fetched
	 * (rather than reversed, so overlapping changes can't leave them wrong).
	 */
	const mutate = async (
		change: (i: InboxItem<P>) => InboxItem<P>,
		request: () => Promise<unknown>,
		countsChange?: (c: InboxCounts) => InboxCounts,
	) => {
		const previous = state.items;
		const changed = previous.map(change);
		set({
			items: changed.filter((i) => belongs(i, options)),
			error: null,
		});
		if (countsChange) deps.adjustCounts?.(countsChange);
		else {
			// The difference the change makes among the items we have loaded.
			let unread = 0;
			let unseen = 0;
			for (let k = 0; k < previous.length; k++) {
				const [before, after] = [weigh(previous[k]), weigh(changed[k])];
				unread += after.unread - before.unread;
				unseen += after.unseen - before.unseen;
			}
			if (unread || unseen)
				deps.adjustCounts?.((c) => ({
					unread: c.unread + unread,
					unseen: c.unseen + unseen,
				}));
		}
		try {
			await request();
		} catch (error) {
			set({ items: previous, error });
			deps.refreshCounts?.();
			throw error;
		}
	};

	const list: InboxList<P> = {
		getState: () => state,

		subscribe(listener) {
			listeners.add(listener);
			if (listeners.size === 1) {
				stopLive = deps.onNotification((item) => {
					if (
						belongs(item, options) &&
						!state.items.some((i) => i.id === item.id)
					)
						set({ items: [item, ...state.items] });
				});
				list.reload();
			}
			return () => {
				listeners.delete(listener);
				if (listeners.size === 0) {
					stopLive?.();
					stopLive = null;
				}
			};
		},

		async reload() {
			const gen = ++generation;
			set({ isLoading: true, error: null });
			try {
				const page = await deps.list(options);
				if (gen === generation)
					set({
						items: page.data,
						nextCursor: page.nextCursor,
						isLoading: false,
					});
			} catch (error) {
				if (gen === generation) set({ isLoading: false, error });
			}
		},

		async loadMore() {
			const cursor = state.nextCursor;
			if (!cursor || state.isLoadingMore) return;
			const gen = generation;
			set({ isLoadingMore: true, error: null });
			try {
				const page = await deps.list({ ...options, cursor });
				if (gen !== generation) return;
				const ids = new Set(state.items.map((i) => i.id));
				set({
					items: [...state.items, ...page.data.filter((i) => !ids.has(i.id))],
					nextCursor: page.nextCursor,
					isLoadingMore: false,
				});
			} catch (error) {
				if (gen === generation) set({ isLoadingMore: false, error });
			}
		},

		update: (id, changes) =>
			mutate(
				(i) => (i.id === id ? apply(i, changes) : i),
				() => deps.update(id, changes),
			),

		markAll: (action) =>
			mutate(
				(i) => apply(i, { [action]: true }),
				() => deps.markAll(action, options.category),
				// Without a category this covers every notification, loaded or not,
				// so the result is known exactly. With one, count what's loaded.
				options.category
					? undefined
					: (c) =>
							action === "seen"
								? { ...c, unseen: 0 }
								: { unread: 0, unseen: 0 },
			),
	};
	return list;
}

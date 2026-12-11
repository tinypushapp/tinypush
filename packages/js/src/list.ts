import type {
	InboxItem,
	InboxPage,
	ItemUpdate,
	ListOptions,
	MarkAllAction,
} from "./types";

export interface InboxListState {
	items: InboxItem[];
	nextCursor: string | null;
	isLoading: boolean;
	isLoadingMore: boolean;
	error: unknown;
}

export interface InboxList {
	getState(): InboxListState;
	/** Calls `listener` after every change. Loads the first page and goes live on the first subscriber. */
	subscribe(listener: () => void): () => void;
	reload(): Promise<void>;
	loadMore(): Promise<void>;
	/** Optimistic: applied at once, rolled back (and `error` set) if the request fails. */
	update(id: string, changes: ItemUpdate): Promise<void>;
	markAll(action: MarkAllAction): Promise<void>;
}

interface Deps {
	list(options: ListOptions): Promise<InboxPage>;
	update(id: string, changes: ItemUpdate): Promise<unknown>;
	markAll(action: MarkAllAction, category?: string): Promise<unknown>;
	onNotification(handler: (item: InboxItem) => void): () => void;
}

const now = () => new Date().toISOString();

/** Applies an update locally, the way the server will. */
function apply(item: InboxItem, changes: ItemUpdate): InboxItem {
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

/** Whether an item belongs in a list filtered by `options`. */
function belongs(item: InboxItem, options: ListOptions): boolean {
	if (options.category && item.category !== options.category) return false;
	const status = options.status ?? "inbox";
	if (status === "archived") return !!item.archivedAt;
	if (item.archivedAt) return false;
	return status === "unread" ? !item.readAt : true;
}

/** A live, paginated view of the inbox for one filter. */
export function createInboxList(
	deps: Deps,
	options: ListOptions = {},
): InboxList {
	const listeners = new Set<() => void>();
	let state: InboxListState = {
		items: [],
		nextCursor: null,
		isLoading: true,
		isLoadingMore: false,
		error: null,
	};
	// Bumped on reload so responses to older requests are dropped.
	let generation = 0;
	let stopLive: (() => void) | null = null;

	const set = (next: Partial<InboxListState>) => {
		state = { ...state, ...next };
		for (const l of listeners) l();
	};

	const mutate = async (
		change: (i: InboxItem) => InboxItem,
		request: () => Promise<unknown>,
	) => {
		const previous = state.items;
		set({
			items: previous.map(change).filter((i) => belongs(i, options)),
			error: null,
		});
		try {
			await request();
		} catch (error) {
			set({ items: previous, error });
			throw error;
		}
	};

	const list: InboxList = {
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
			),
	};
	return list;
}

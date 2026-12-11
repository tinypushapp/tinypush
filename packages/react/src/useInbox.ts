import type { ListOptions } from "@tinypush/js";
import { useMemo, useSyncExternalStore } from "react";
import { useTinyPush } from "./context";

/**
 * A page of the inbox with live inserts, pagination and optimistic updates.
 *
 * ```tsx
 * const { items, isLoading, error, reload, loadMore, markRead } = useInbox({ status: "unread" });
 * ```
 *
 * New notifications matching the filter are prepended as they arrive. Updates
 * show immediately and roll back (setting `error`) if the request fails; the
 * returned promise rejects too.
 */
export function useInbox(options: ListOptions = {}) {
	const tp = useTinyPush();
	const { status, category, limit } = options;
	const list = useMemo(
		() => tp.inbox.createList({ status, category, limit }),
		[tp, status, category, limit],
	);
	const state = useSyncExternalStore(
		list.subscribe,
		list.getState,
		list.getState,
	);

	return {
		...state,
		hasMore: state.nextCursor !== null,
		isEmpty: !state.isLoading && !state.error && state.items.length === 0,
		reload: list.reload,
		loadMore: list.loadMore,
		update: list.update,
		markRead: (id: string) => list.update(id, { read: true }),
		markUnread: (id: string) => list.update(id, { read: false }),
		archive: (id: string) => list.update(id, { archived: true }),
		markAllRead: () => list.markAll("read"),
		markAllSeen: () => list.markAll("seen"),
	};
}

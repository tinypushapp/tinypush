import type { ConnectionStatus, InboxCounts, InboxItem } from "@tinypush/js";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTinyPush } from "./context";

/** Live connection status: idle | connecting | live | reconnecting. */
export function useConnectionStatus(): ConnectionStatus {
	const tp = useTinyPush();
	return useSyncExternalStore(
		tp.onStatus,
		() => tp.status,
		() => "idle",
	);
}

interface CountsState {
	counts: InboxCounts | null;
	error: unknown;
}

/**
 * Unread and unseen counts. Loaded once over HTTP, then kept current by the
 * live connection (which the hook keeps open while mounted).
 */
export function useInboxCounts(): CountsState & {
	unread: number;
	unseen: number;
} {
	const tp = useTinyPush();
	const live = useSyncExternalStore(
		tp.onCounts,
		() => tp.counts,
		() => null,
	);
	const [initial, setInitial] = useState<CountsState>({
		counts: null,
		error: null,
	});

	useEffect(() => {
		let active = true;
		tp.inbox.counts().then(
			(counts) => active && setInitial({ counts, error: null }),
			(error: unknown) => active && setInitial({ counts: null, error }),
		);
		return () => {
			active = false;
		};
	}, [tp]);

	const counts = live ?? initial.counts;
	return {
		counts,
		error: counts ? null : initial.error,
		unread: counts?.unread ?? 0,
		unseen: counts?.unseen ?? 0,
	};
}

/** Calls `handler` for each new notification while mounted (once per browser tab). */
export function useNotificationEvents(
	handler: (item: InboxItem) => void,
): void {
	const tp = useTinyPush();
	const ref = useRef(handler);
	ref.current = handler;
	useEffect(() => tp.onNotification((item) => ref.current(item)), [tp]);
}

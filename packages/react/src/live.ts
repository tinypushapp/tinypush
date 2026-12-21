import type {
	ConnectionStatus,
	InboxCounts,
	InboxItem,
	NotificationPayload,
	Toast,
} from "@tinypush/js";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTinyPush } from "./context";
import { toError } from "./errors";

/** Live connection status: idle | connecting | live | reconnecting. */
export function useConnectionStatus(): ConnectionStatus {
	const tp = useTinyPush();
	return useSyncExternalStore(
		tp.onStatus,
		() => tp.status,
		() => "idle",
	);
}

/**
 * Unread and unseen counts. Loaded over HTTP, then kept current by the live
 * connection (kept open while mounted) and by optimistic updates from
 * useInbox and <Inbox />, which change them the moment an item is read.
 */
export function useInboxCounts(): {
	counts: InboxCounts | null;
	error: Error | null;
	unread: number;
	unseen: number;
} {
	const tp = useTinyPush();
	const counts = useSyncExternalStore(
		tp.onCounts,
		() => tp.counts,
		() => null,
	);
	const [error, setError] = useState<Error | null>(null);

	useEffect(() => {
		let active = true;
		tp.inbox.counts().then(
			() => active && setError(null),
			(e: unknown) => active && setError(toError(e)),
		);
		return () => {
			active = false;
		};
	}, [tp]);

	return {
		counts,
		error: counts ? null : error,
		unread: counts?.unread ?? 0,
		unseen: counts?.unseen ?? 0,
	};
}

/** Calls `handler` for each new notification while mounted (once per browser tab). */
export function useNotificationEvents<P = NotificationPayload>(
	handler: (item: InboxItem<P>) => void,
): void {
	const tp = useTinyPush<P>();
	const ref = useRef(handler);
	ref.current = handler;
	useEffect(() => tp.onNotification((item) => ref.current(item)), [tp]);
}

/** Calls `handler` for each toast (a broadcast to everyone connected) while mounted. */
export function useToastEvents<P = NotificationPayload>(
	handler: (toast: Toast<P>) => void,
): void {
	const tp = useTinyPush<P>();
	const ref = useRef(handler);
	ref.current = handler;
	useEffect(() => tp.onToast((toast) => ref.current(toast)), [tp]);
}

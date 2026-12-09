import { useQueryClient } from "@tanstack/react-query";
import type { InboxCountsResponse, ListInboxResponse } from "@tinypush/sdk";
import { useEffect, useRef, useState } from "react";
import { connect } from "./api.ts";
import { loadSession } from "./session.ts";

type Item = ListInboxResponse["data"][number];
export type StreamStatus = "connecting" | "live" | "reconnecting";

/**
 * Subscribes to GET /v1/inbox/stream with EventSource.
 *
 * - `counts` events update the badge directly.
 * - `notification` events refresh the list and call `onNotification` once per id.
 *
 * EventSource reconnects by itself and sends Last-Event-ID, so missed
 * notifications are replayed. If the stream is refused (e.g. the token
 * expired), we fetch a fresh token and reopen.
 */
export function useInboxStream(onNotification: (item: Item) => void) {
	const qc = useQueryClient();
	const [status, setStatus] = useState<StreamStatus>("connecting");
	const handler = useRef(onNotification);
	handler.current = onNotification;

	useEffect(() => {
		let source: EventSource | null = null;
		let retry: ReturnType<typeof setTimeout> | undefined;
		let disposed = false;
		const seen = new Set<string>();

		const open = (token: string) => {
			source = new EventSource(
				`/v1/inbox/stream?token=${encodeURIComponent(token)}`,
			);
			source.onopen = () => setStatus("live");
			source.addEventListener("counts", (e) => {
				qc.setQueryData<InboxCountsResponse>(
					["inbox", "count"],
					JSON.parse(e.data),
				);
			});
			source.addEventListener("notification", (e) => {
        const item = JSON.parse(e.data) as Item;
        console.log("received ", item);
				if (seen.has(item.id)) return; // catch-up can overlap with live events
				seen.add(item.id);
				qc.invalidateQueries({ queryKey: ["inbox", "list"] });
				handler.current(item);
			});
			source.onerror = () => {
				setStatus("reconnecting");
				// CONNECTING: the browser retries on its own. CLOSED: it gave up (HTTP error), so renew the token.
				if (source?.readyState !== EventSource.CLOSED) return;
				retry = setTimeout(async () => {
					const s = loadSession();
					if (disposed || !s) return;
					try {
						open((await connect(s.apiKey, s.userId)).token);
					} catch {
						source?.close();
						retry = setTimeout(() => !disposed && open(s.token), 5000);
					}
				}, 1000);
			};
		};

		const token = loadSession()?.token;
		if (token) open(token);
		return () => {
			disposed = true;
			clearTimeout(retry);
			source?.close();
		};
	}, [qc]);

	return status;
}

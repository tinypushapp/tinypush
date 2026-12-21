import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { InboxCountsResponse, ListInboxResponse } from "@tinypush/sdk";
import { useEffect, useRef, useState } from "react";
import { API_BASE_URL } from "../../../lib/config.ts";
import { type InboxTab, testbedService } from "../services/testbed.service.ts";

export type InboxItem = ListInboxResponse["data"][number];
/** What the pop-up shows: a stored notification or a broadcast toast. */
export type ToastItem = Pick<InboxItem, "id" | "category" | "payload">;
export type StreamStatus = "connecting" | "live" | "reconnecting";

export function useTestbedInbox(
	projectId: string,
	userId: string,
	tab: InboxTab,
	isAutoMarkSeen: boolean,
) {
	const qc = useQueryClient();
	const [streamStatus, setStreamStatus] = useState<StreamStatus>("connecting");
	const [latestToast, setLatestToast] = useState<ToastItem | null>(null);
	const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
	const autoMarkRef = useRef(isAutoMarkSeen);
	autoMarkRef.current = isAutoMarkSeen;

	const tokenQuery = useQuery({
		queryKey: ["testbed", "token", projectId, userId],
		queryFn: () => testbedService.issueToken(projectId, userId),
		enabled: Boolean(projectId && userId),
		staleTime: 10 * 60_000,
	});

	const token = tokenQuery.data?.token;

	const counts = useQuery({
		queryKey: ["testbed", "count", projectId, userId],
		queryFn: () => testbedService.getCounts(token as string),
		enabled: Boolean(token),
	});

	const list = useQuery({
		queryKey: ["testbed", "list", projectId, userId, tab],
		queryFn: () => testbedService.listInbox(token as string, tab),
		enabled: Boolean(token),
	});

	const invalidateInbox = () =>
		qc.invalidateQueries({ queryKey: ["testbed", "list", projectId, userId] });

	const invalidateAll = () => {
		void qc.invalidateQueries({
			queryKey: ["testbed", "count", projectId, userId],
		});
		void invalidateInbox();
		void qc.invalidateQueries({ queryKey: ["projects", projectId] });
	};

	const updateItem = useMutation({
		mutationFn: ({
			id,
			...body
		}: {
			id: string;
			seen?: boolean;
			read?: boolean;
			archived?: boolean;
		}) => testbedService.updateItem(token as string, id, body),
		onSuccess: invalidateAll,
	});

	const markAll = useMutation({
		mutationFn: (action: "seen" | "read" | "archived") =>
			testbedService.markAll(token as string, action),
		onSuccess: invalidateAll,
	});

	// Mark existing unseen items as seen once when connected with isAutoMarkSeen enabled.
	const unseenCount = counts.data?.unseen ?? 0;
	useEffect(() => {
		if (!token || !isAutoMarkSeen || unseenCount === 0 || markAll.isPending) {
			return;
		}
		markAll.mutate("seen");
	}, [token, isAutoMarkSeen, unseenCount, markAll]);

	// Live SSE stream for this end-user token.
	useEffect(() => {
		if (!token) return;
		setStreamStatus("connecting");
		let disposed = false;
		let retry: ReturnType<typeof setTimeout> | undefined;
		const seenIds = new Set<string>();
		let source: EventSource | null = null;

		const showToast = (item: ToastItem) => {
			setLatestToast(item);
			clearTimeout(toastTimer.current);
			toastTimer.current = setTimeout(() => setLatestToast(null), 5000);
		};

		const open = () => {
			const streamUrl = `${API_BASE_URL}/v1/inbox/stream?token=${encodeURIComponent(token)}`;
			source = new EventSource(streamUrl);

			source.onopen = () => setStreamStatus("live");

			source.addEventListener("counts", (e) => {
				qc.setQueryData<InboxCountsResponse>(
					["testbed", "count", projectId, userId],
					JSON.parse(e.data) as InboxCountsResponse,
				);
			});

			source.addEventListener("notification", (e) => {
				const item = JSON.parse(e.data) as InboxItem;
				if (seenIds.has(item.id)) return;
				seenIds.add(item.id);
				void qc.invalidateQueries({
					queryKey: ["testbed", "list", projectId, userId],
				});
				void qc.invalidateQueries({
					queryKey: ["projects", projectId, "notifications"],
				});
				showToast(item);

				if (autoMarkRef.current && !item.seenAt) {
					void testbedService
						.updateItem(token, item.id, { seen: true })
						.then(() => {
							void qc.invalidateQueries({
								queryKey: ["testbed", "count", projectId, userId],
							});
							void qc.invalidateQueries({
								queryKey: ["testbed", "list", projectId, userId],
							});
							void qc.invalidateQueries({ queryKey: ["projects", projectId] });
						});
				}
			});

			source.addEventListener("toast", (e) => {
				showToast(JSON.parse(e.data) as ToastItem);
			});

			source.onerror = () => {
				setStreamStatus("reconnecting");
				if (source?.readyState !== EventSource.CLOSED) return;
				retry = setTimeout(() => {
					if (!disposed) {
						void qc.invalidateQueries({
							queryKey: ["testbed", "token", projectId, userId],
						});
					}
				}, 1500);
			};
		};

		open();

		return () => {
			disposed = true;
			clearTimeout(retry);
			clearTimeout(toastTimer.current);
			source?.close();
		};
	}, [token, projectId, userId, qc]);

	return {
		tokenQuery,
		counts,
		list,
		streamStatus,
		latestToast,
		dismissToast: () => setLatestToast(null),
		updateItem,
		markAll,
	};
}

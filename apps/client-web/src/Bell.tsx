import {
	inboxCounts,
	type ListInboxResponse,
	listInbox,
	markAllInbox,
	updateInboxItem,
} from "@tinypush/sdk";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { unwrap, withFreshToken } from "./api.ts";
import { useInboxStream } from "./useInboxStream.ts";

type Item = ListInboxResponse["data"][number];
type Tab = "inbox" | "unread" | "archived";

const timeAgo = (iso: string) => {
	const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
	if (s < 60) return "just now";
	if (s < 3600) return `${Math.floor(s / 60)}m ago`;
	if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
	return new Date(iso).toLocaleDateString();
};
const text = (item: Item, key: "title" | "body") => {
	const v = (item.payload as Record<string, unknown> | null)?.[key];
	return typeof v === "string" ? v : "";
};

/** Notification bell + dropdown inbox, kept live over SSE. */
export function Bell() {
	const qc = useQueryClient();
	const [open, setOpen] = useState(false);
	const [tab, setTab] = useState<Tab>("inbox");
	const [toast, setToast] = useState<Item | null>(null);
	const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
	const ref = useRef<HTMLDivElement>(null);

	const count = useQuery({
		queryKey: ["inbox", "count"],
		queryFn: () => withFreshToken(() => unwrap(inboxCounts())),
	});
	const list = useQuery({
		queryKey: ["inbox", "list", tab],
		queryFn: () =>
			withFreshToken(() =>
				unwrap(listInbox({ query: { status: tab, limit: 30 } })),
			),
	});

	// Live updates: counts go straight into the badge; new notifications toast
	// while the panel is closed.
	const openRef = useRef(open);
	openRef.current = open;
	const status = useInboxStream((item) => {
		if (openRef.current) return;
		setToast(item);
		clearTimeout(toastTimer.current);
		toastTimer.current = setTimeout(() => setToast(null), 4000);
	});

	// Close on outside click.
	useEffect(() => {
		if (!open) return;
		const onClick = (e: MouseEvent) => {
			if (!ref.current?.contains(e.target as Node)) setOpen(false);
		};
		document.addEventListener("mousedown", onClick);
		return () => document.removeEventListener("mousedown", onClick);
	}, [open]);

	const refresh = () => qc.invalidateQueries({ queryKey: ["inbox"] });
	const update = useMutation({
		mutationFn: ({
			id,
			...body
		}: {
			id: string;
			read?: boolean;
			archived?: boolean;
		}) =>
			withFreshToken(() =>
				unwrap(updateInboxItem({ path: { notificationId: id }, body })),
			),
		onSuccess: refresh,
	});
	const markAll = useMutation({
		mutationFn: (action: "seen" | "read") =>
			withFreshToken(() => unwrap(markAllInbox({ body: { action } }))),
		onSuccess: refresh,
	});

	const unread = count.data?.unread ?? 0;
	const unseen = count.data?.unseen ?? 0;

	function toggle() {
		const next = !open;
		setOpen(next);
		setToast(null);
		// Opening the panel counts as "viewed" for everything in it.
		if (next && unseen > 0) markAll.mutate("seen");
	}

	return (
		<div className="bell" ref={ref}>
			<button
				type="button"
				className="bell-button"
				onClick={toggle}
				aria-label={`Notifications, ${unread} unread`}
			>
				<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
					<path
						fill="currentColor"
						d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2Z"
					/>
				</svg>
				{unread > 0 && (
					<span className={`badge ${unseen > 0 ? "pulse" : ""}`}>
						{unread > 99 ? "99+" : unread}
					</span>
				)}
			</button>

			{toast && !open && (
				<button type="button" className="toast" onClick={toggle}>
					<strong>{text(toast, "title") || "New notification"}</strong>
					<span>{text(toast, "body")}</span>
				</button>
			)}

			{open && (
				<div className="panel-pop" role="dialog" aria-label="Notifications">
					<div className="pop-head">
						<strong>
							Notifications{" "}
							<span
								className={`status ${status}`}
								title={`Stream: ${status}`}
							/>
						</strong>
						<button
							type="button"
							className="link"
							disabled={unread === 0 || markAll.isPending}
							onClick={() => markAll.mutate("read")}
						>
							Mark all as read
						</button>
					</div>
					<div className="pop-tabs">
						{(["inbox", "unread", "archived"] as const).map((t) => (
							<button
								key={t}
								type="button"
								className={tab === t ? "on" : ""}
								onClick={() => setTab(t)}
							>
								{t === "inbox"
									? "All"
									: t === "unread"
										? `Unread${unread ? ` (${unread})` : ""}`
										: "Archived"}
							</button>
						))}
					</div>
					<ul className="items">
						{list.data?.data.length === 0 && (
							<li className="empty">
								{tab === "unread"
									? "You're all caught up."
									: tab === "archived"
										? "Nothing archived."
										: "No notifications yet."}
							</li>
						)}
						{list.data?.data.map((item) => (
							<li
								key={item.id}
								className={item.readAt ? "item" : "item unread"}
							>
								<button
									type="button"
									className="item-main"
									onClick={() =>
										!item.readAt && update.mutate({ id: item.id, read: true })
									}
								>
									<span className="dot" aria-hidden="true" />
									<span className="item-text">
										<strong>{text(item, "title") || "(no title)"}</strong>
										{text(item, "body") && <span>{text(item, "body")}</span>}
										<small>
											{timeAgo(item.createdAt)}
											{item.category && ` · ${item.category}`}
										</small>
									</span>
								</button>
								<span className="item-actions">
									{item.readAt && !item.archivedAt && (
										<button
											type="button"
											className="link small"
											onClick={() =>
												update.mutate({ id: item.id, read: false })
											}
										>
											Mark unread
										</button>
									)}
									<button
										type="button"
										className="link small"
										onClick={() =>
											update.mutate({ id: item.id, archived: !item.archivedAt })
										}
									>
										{item.archivedAt ? "Unarchive" : "Archive"}
									</button>
								</span>
							</li>
						))}
					</ul>
				</div>
			)}
		</div>
	);
}

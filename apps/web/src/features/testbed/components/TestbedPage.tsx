import { type FormEvent, useState } from "react";
import { Link, useSearchParams } from "react-router";
import {
	EmptyState,
	ErrorBanner,
	Icon,
	SkeletonTable,
	TimeDisplay,
} from "../../../components/shared/index.ts";
import { readFormValues } from "../../../lib/form.ts";
import { useSendNotification } from "../../notifications/hooks/useNotifications.ts";
import { useProjectId } from "../../projects/index.ts";
import { StatusDot } from "../../system/index.ts";
import { type InboxItem, useTestbedInbox } from "../hooks/useTestbedInbox.ts";
import type { InboxTab } from "../services/testbed.service.ts";
import "../testbed.css";

function readPayloadText(
	item: Pick<InboxItem, "payload">,
	key: "title" | "body",
): string {
	const value = (item.payload as Record<string, unknown> | null)?.[key];
	return typeof value === "string" ? value : "";
}

const STREAM_LABELS = {
	live: { label: "Connected", dot: "ok" as const },
	connecting: { label: "Connecting…", dot: "unknown" as const },
	reconnecting: { label: "Reconnecting…", dot: "warn" as const },
};

export function TestbedPage() {
	const projectId = useProjectId();
	const [searchParams, setSearchParams] = useSearchParams();
	const activeUserId = searchParams.get("userId")?.trim() || "user_1";

	const [tab, setTab] = useState<InboxTab>("inbox");
	const [isAutoMarkSeen, setIsAutoMarkSeen] = useState(true);
	const [userDraft, setUserDraft] = useState(activeUserId);

	const inbox = useTestbedInbox(projectId, activeUserId, tab, isAutoMarkSeen);
	const sendPing = useSendNotification(projectId);

	const items = inbox.list.data?.data ?? [];
	const unread = inbox.counts.data?.unread ?? 0;
	const unseen = inbox.counts.data?.unseen ?? 0;
	const streamMeta = STREAM_LABELS[inbox.streamStatus];

	function handleConnectUser(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const next = readFormValues(e.currentTarget).userId?.trim() || "user_1";
		setUserDraft(next);
		setSearchParams({ userId: next });
	}

	function handleSendPing() {
		sendPing.mutate({
			userIds: [activeUserId],
			category: "testbed",
			payload: {
				title: "Test notification",
				body: `Delivered over SSE to ${activeUserId} at ${new Date().toLocaleTimeString()}.`,
			},
		});
	}

	return (
		<div className="tp-page">
			<div className="tp-testbed-bar">
				<form className="tp-testbed-user-form" onSubmit={handleConnectUser}>
					<label className="small muted" htmlFor="testbed-user-id">
						Acting as user
					</label>
					<input
						id="testbed-user-id"
						name="userId"
						className="tp-input"
						value={userDraft}
						onChange={(e) => setUserDraft(e.target.value)}
						placeholder="user_1"
						required
					/>
					<button type="submit" className="tp-btn">
						Connect
					</button>
				</form>

				<div className="tp-testbed-status">
					<StatusDot status={streamMeta.dot} />
					<span>{streamMeta.label}</span>
					<button
						type="button"
						className="tp-btn tp-btn-accent"
						disabled={sendPing.isPending}
						onClick={handleSendPing}
					>
						{sendPing.isPending ? "Sending…" : "Send test notification"}
					</button>
					<Link
						to={`/projects/${projectId}/notifications?userId=${encodeURIComponent(activeUserId)}`}
						className="tp-btn"
					>
						View in Notifications
					</Link>
				</div>
			</div>

			<div className="tp-testbed-appbar">
				<div className="tp-testbed-appbar-brand">
					<span>Your app’s inbox</span>
					<code className="tp-mono small muted">{activeUserId}</code>
				</div>
				<div className="tp-testbed-bell-wrap">
					<label
						className="small muted"
						style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
					>
						<input
							type="checkbox"
							checked={isAutoMarkSeen}
							onChange={(e) => setIsAutoMarkSeen(e.target.checked)}
						/>
						Auto-mark viewed on arrival
					</label>
					<button
						type="button"
						className="tp-btn is-icon tp-testbed-bell-btn"
						aria-label="Mark all viewed"
						title={
							unseen > 0
								? `${unseen} unseen — click to mark viewed`
								: "Inbox up to date"
						}
						onClick={() => {
							if (unseen > 0) inbox.markAll.mutate("seen");
						}}
					>
						<Icon name="bell" />
						{unread > 0 && <span className="tp-testbed-badge">{unread}</span>}
					</button>
				</div>
			</div>

			{inbox.latestToast && (
				<div className="tp-testbed-toast" role="status">
					<div>
						<strong>
							{readPayloadText(inbox.latestToast, "title") ||
								"New notification"}
						</strong>
						{readPayloadText(inbox.latestToast, "body") && (
							<p className="small" style={{ margin: "4px 0 0" }}>
								{readPayloadText(inbox.latestToast, "body")}
							</p>
						)}
					</div>
					<button type="button" className="tp-btn" onClick={inbox.dismissToast}>
						Dismiss
					</button>
				</div>
			)}

			<ErrorBanner
				error={inbox.tokenQuery.error ?? inbox.list.error ?? sendPing.error}
				onRetry={() => {
					void inbox.tokenQuery.refetch();
					void inbox.list.refetch();
				}}
			/>

			<div className="tp-notif-toolbar">
				<fieldset className="tp-segmented" aria-label="Show">
					{(["inbox", "unread", "archived"] as const).map((t) => (
						<button
							key={t}
							type="button"
							className={tab === t ? "is-active" : ""}
							aria-pressed={tab === t}
							onClick={() => setTab(t)}
						>
							{t === "inbox"
								? "Inbox"
								: t === "unread"
									? `Unread (${unread})`
									: "Archived"}
						</button>
					))}
				</fieldset>

				<div className="tp-notif-actions">
					{unseen > 0 && (
						<button
							type="button"
							className="tp-btn"
							disabled={inbox.markAll.isPending}
							onClick={() => inbox.markAll.mutate("seen")}
						>
							Mark all viewed ({unseen})
						</button>
					)}
					{unread > 0 && (
						<button
							type="button"
							className="tp-btn"
							disabled={inbox.markAll.isPending}
							onClick={() => inbox.markAll.mutate("read")}
						>
							Mark all read
						</button>
					)}
				</div>
			</div>

			{inbox.tokenQuery.isLoading || inbox.list.isLoading ? (
				<SkeletonTable rows={4} columns={2} />
			) : inbox.list.isSuccess && items.length === 0 ? (
				<EmptyState
					title={`No ${tab === "archived" ? "archived" : tab === "unread" ? "unread" : ""} notifications for ${activeUserId}`}
					description="Send a test notification above and watch it arrive here."
				/>
			) : (
				<ul className="tp-testbed-list">
					{items.map((item) => {
						const title =
							readPayloadText(item, "title") || "Untitled notification";
						const body = readPayloadText(item, "body");
						return (
							<li
								key={item.id}
								className={`tp-testbed-item ${!item.readAt ? "is-unread" : ""}`}
							>
								<div className="tp-testbed-item-copy">
									<div className="tp-testbed-item-meta">
										<strong>{title}</strong>
										{item.category && (
											<span className="tp-pill">{item.category}</span>
										)}
										<span
											className={`tp-pill ${item.readAt ? "is-ok" : item.seenAt ? "is-accent" : ""}`}
										>
											{item.readAt ? "Read" : item.seenAt ? "Viewed" : "Sent"}
										</span>
										<TimeDisplay value={item.createdAt} relative />
									</div>
									{body && (
										<p className="small muted" style={{ margin: 0 }}>
											{body}
										</p>
									)}
								</div>
								<div className="tp-testbed-item-actions">
									<button
										type="button"
										className="tp-btn tp-btn-sm"
										disabled={inbox.updateItem.isPending}
										onClick={() =>
											inbox.updateItem.mutate({
												id: item.id,
												read: !item.readAt,
											})
										}
									>
										{item.readAt ? "Mark unread" : "Mark read"}
									</button>
									<button
										type="button"
										className="tp-btn tp-btn-sm"
										disabled={inbox.updateItem.isPending}
										onClick={() =>
											inbox.updateItem.mutate({
												id: item.id,
												archived: !item.archivedAt,
											})
										}
									>
										{item.archivedAt ? "Unarchive" : "Archive"}
									</button>
								</div>
							</li>
						);
					})}
				</ul>
			)}
		</div>
	);
}

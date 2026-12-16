import { Fragment, useState } from "react";
import { Link } from "react-router";
import {
	EmptyState,
	ErrorBanner,
	FilterBar,
	RefreshIcon,
	TimeDisplay,
} from "../../../components/shared/index.ts";
import { useFilters } from "../../../hooks/useFilters.ts";
import { useProjectId } from "../../projects/index.ts";
import { StatusDot } from "../../system/index.ts";
import { useNotificationsList } from "../hooks/useNotifications.ts";
import { NotificationInspector } from "./NotificationInspector.tsx";
import {
	formatSendFlash,
	SendNotificationPanel,
} from "./SendNotificationPanel.tsx";
import "../notifications.css";

function getStatusPill(item: {
	archivedAt: string | null;
	readAt: string | null;
	seenAt: string | null;
}) {
	if (item.archivedAt) return { label: "Archived", cls: "tp-pill" };
	if (item.readAt) return { label: "Read", cls: "tp-pill is-ok" };
	if (item.seenAt) return { label: "Viewed", cls: "tp-pill is-accent" };
	return { label: "Sent", cls: "tp-pill" };
}

export function NotificationsPage() {
	const projectId = useProjectId();
	const f = useFilters();
	const [openId, setOpenId] = useState<string | null>(null);
	const [showSend, setShowSend] = useState(false);
	const [isLiveTail, setIsLiveTail] = useState(false);
	const [flash, setFlash] = useState<{
		message: string;
		userId?: string;
	} | null>(null);

	const query = { limit: 25, ...f.query };
	const list = useNotificationsList(
		projectId,
		query,
		isLiveTail ? 5_000 : false,
	);
	const rows = list.data?.pages.flatMap((p) => p.data) ?? [];
	const hasFilters = !!(f.category || f.userId);

	return (
		<div className="tp-page">
			<div className="tp-notif-toolbar">
				<FilterBar showUser />
				<div className="tp-notif-actions">
					<button
						type="button"
						className={`tp-btn tp-btn-sm ${isLiveTail ? "tp-btn-secondary is-tail-active" : "tp-btn-secondary"}`}
						onClick={() => setIsLiveTail((prev) => !prev)}
						title="Auto-refresh feed every 5 seconds"
					>
						<StatusDot status={isLiveTail ? "ok" : "unknown"} />
						<span>{isLiveTail ? "Live tail: On" : "Live tail"}</span>
					</button>
					<button
						type="button"
						className="tp-btn tp-btn-secondary tp-btn-sm"
						onClick={() => void list.refetch()}
						disabled={list.isFetching}
						aria-label="Refresh notifications"
						title="Refresh notifications"
					>
						<RefreshIcon spinning={list.isFetching} />
					</button>
					<button
						type="button"
						className={
							showSend
								? "tp-btn tp-btn-secondary tp-btn-sm"
								: "tp-btn tp-btn-accent tp-btn-sm"
						}
						onClick={() => {
							setFlash(null);
							setShowSend((prev) => !prev);
						}}
					>
						{showSend ? "Close composer" : "Send notification"}
					</button>
				</div>
			</div>

			{flash && (
				<div className="tp-flash-banner" role="status">
					<span>{flash.message}</span>
					<div style={{ display: "flex", alignItems: "center", gap: 8 }}>
						<Link
							to={
								flash.userId
									? `../testbed?userId=${encodeURIComponent(flash.userId)}`
									: "../testbed"
							}
							target="_blank"
							rel="noopener noreferrer"
							className="tp-btn tp-btn-secondary tp-btn-sm"
						>
							Watch it arrive →
						</Link>
						<button
							type="button"
							className="tp-btn tp-btn-ghost tp-btn-sm"
							onClick={() => setFlash(null)}
						>
							Dismiss
						</button>
					</div>
				</div>
			)}

			{showSend && (
				<SendNotificationPanel
					projectId={projectId}
					userIds={f.userId ? [f.userId] : []}
					onDone={(sent, recipients, webPush) => {
						setShowSend(false);
						if (sent) {
							setFlash({
								message: formatSendFlash(sent, webPush),
								userId: recipients?.[0],
							});
						}
					}}
				/>
			)}

			<ErrorBanner error={list.error} onRetry={() => void list.refetch()} />

			{list.isLoading ? (
				<div className="tp-card" aria-busy="true">
					<div className="tp-skel" style={{ height: 18, width: "100%" }} />
					<div
						className="tp-skel"
						style={{ height: 18, width: "100%", marginTop: 12 }}
					/>
					<div
						className="tp-skel"
						style={{ height: 18, width: "85%", marginTop: 12 }}
					/>
				</div>
			) : list.isSuccess && rows.length === 0 ? (
				<EmptyState
					title={
						hasFilters
							? "No notifications match these filters"
							: "No notifications in this range"
					}
					description={
						hasFilters
							? "Try clearing the category or user ID filter, or expanding the date range."
							: "Click 'Send notification' above to dispatch one and inspect it here."
					}
					action={
						!hasFilters && !showSend ? (
							<button
								type="button"
								className="tp-btn tp-btn-accent tp-btn-sm"
								onClick={() => setShowSend(true)}
							>
								Send notification
							</button>
						) : undefined
					}
				/>
			) : (
				rows.length > 0 && (
					<div className="tp-table-wrap">
						<table className="tp-table">
							<thead>
								<tr>
									<th>Created</th>
									<th>User</th>
									<th>Category</th>
									<th>Title</th>
									<th>Status</th>
								</tr>
							</thead>
							<tbody>
								{rows.map((n) => {
									const isOpen = openId === n.id;
									const status = getStatusPill(n);
									const title = String(
										(n.payload as { title?: unknown })?.title ?? "",
									);

									return (
										<Fragment key={n.id}>
											<tr
												className={`is-clickable ${isOpen ? "is-expanded" : ""}`}
												onClick={() => setOpenId(isOpen ? null : n.id)}
											>
												<td>
													<TimeDisplay value={n.createdAt} />
												</td>
												<td>
													<code className="tp-mono">{n.userId}</code>
												</td>
												<td>
													{n.category ? (
														<span className="tp-pill">{n.category}</span>
													) : (
														<span className="muted">—</span>
													)}
												</td>
												<td>
													{title || <span className="muted">(no title)</span>}
												</td>
												<td>
													<span className={status.cls}>{status.label}</span>
												</td>
											</tr>
											{isOpen && (
												<tr>
													<td colSpan={5} style={{ padding: 12 }}>
														<NotificationInspector item={n} />
													</td>
												</tr>
											)}
										</Fragment>
									);
								})}
							</tbody>
						</table>
					</div>
				)
			)}

			{list.hasNextPage && (
				<div className="tp-load-more-wrap">
					<button
						type="button"
						className="tp-btn tp-btn-secondary"
						disabled={list.isFetchingNextPage}
						onClick={() => list.fetchNextPage()}
					>
						{list.isFetchingNextPage ? "Loading..." : "Load more"}
					</button>
				</div>
			)}
		</div>
	);
}

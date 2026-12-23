import { Fragment, useState } from "react";
import { Link, useSearchParams } from "react-router";
import {
	EmptyState,
	ErrorBanner,
	FilterBar,
	Icon,
	SkeletonTable,
	TimeDisplay,
} from "../../../components/shared/index.ts";
import { Dialog } from "../../../components/ui/index.ts";
import { useFilters } from "../../../hooks/useFilters.ts";
import { useProjectId } from "../../projects/index.ts";
import { StatusDot } from "../../system/index.ts";
import { useNotificationsList } from "../hooks/useNotifications.ts";
import { notificationTitle } from "../utils.ts";
import { NotificationInspector } from "./NotificationInspector.tsx";
import { NotificationStatus } from "./NotificationStatus.tsx";
import {
	formatSendFlash,
	SendNotificationPanel,
} from "./SendNotificationPanel.tsx";
import "../notifications.css";

export function NotificationsPage() {
	const projectId = useProjectId();
	const f = useFilters();
	const [openId, setOpenId] = useState<string | null>(null);
	// In the URL, so other pages can link straight to the composer.
	const [searchParams, setSearchParams] = useSearchParams();
	const isComposing = searchParams.has("compose");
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

	function setComposing(next: boolean) {
		if (next) setFlash(null);
		setSearchParams(
			(prev) => {
				const p = new URLSearchParams(prev);
				if (next) p.set("compose", "1");
				else p.delete("compose");
				return p;
			},
			{ replace: true },
		);
	}

	return (
		<div className="tp-page">
			<div className="tp-notif-toolbar">
				<FilterBar showUser />
				<div className="tp-notif-actions">
					<button
						type="button"
						className="tp-btn"
						aria-pressed={isLiveTail}
						onClick={() => setIsLiveTail((prev) => !prev)}
						title="Refresh the list every 5 seconds"
					>
						<StatusDot status={isLiveTail ? "ok" : "unknown"} />
						<span>{isLiveTail ? "Live" : "Go live"}</span>
					</button>
					<button
						type="button"
						className="tp-btn is-icon"
						onClick={() => void list.refetch()}
						disabled={list.isFetching}
						aria-label="Refresh notifications"
						title="Refresh notifications"
					>
						<Icon
							name="refresh"
							size={15}
							className={list.isFetching ? "tp-icon-spin" : undefined}
						/>
					</button>
					<button
						type="button"
						className="tp-btn tp-btn-accent"
						onClick={() => setComposing(true)}
					>
						<Icon name="send" size={15} />
						Send notification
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
							className="tp-btn tp-btn-sm"
						>
							Open their inbox
						</Link>
						<button
							type="button"
							className="tp-btn tp-btn-sm"
							onClick={() => setFlash(null)}
						>
							Dismiss
						</button>
					</div>
				</div>
			)}

			<Dialog
				open={isComposing}
				onClose={() => setComposing(false)}
				variant="drawer"
				title="Send notification"
				description="Saved to the user’s inbox and shown live in every tab they have open."
			>
				<SendNotificationPanel
					projectId={projectId}
					userIds={f.userId ? [f.userId] : []}
					onDone={(sent, recipients, webPush) => {
						setComposing(false);
						if (sent) {
							setFlash({
								message: formatSendFlash(sent, webPush),
								userId: recipients?.[0],
							});
						}
					}}
				/>
			</Dialog>

			<ErrorBanner error={list.error} onRetry={() => void list.refetch()} />

			{list.isLoading ? (
				<SkeletonTable rows={10} columns={5} />
			) : list.isSuccess && rows.length === 0 ? (
				<EmptyState
					title={
						hasFilters
							? "No notifications match these filters"
							: "No notifications in this range"
					}
					description={
						hasFilters
							? "Clear the category or user ID, or pick a longer range."
							: "Send one to see it here with its status and payload."
					}
					action={
						!hasFilters ? (
							<button
								type="button"
								className="tp-btn tp-btn-accent tp-btn-sm"
								onClick={() => setComposing(true)}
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
									<th>Title</th>
									<th>User</th>
									<th>Category</th>
									<th>Status</th>
									<th>Sent</th>
								</tr>
							</thead>
							<tbody>
								{rows.map((n) => {
									const isOpen = openId === n.id;
									const title = notificationTitle(n);

									return (
										<Fragment key={n.id}>
											<tr
												className={`is-clickable ${isOpen ? "is-expanded" : ""}`}
												onClick={() => setOpenId(isOpen ? null : n.id)}
											>
												<td>
													<button
														type="button"
														className="tp-notif-toggle"
														aria-expanded={isOpen}
													>
														<Icon
															name="chevronRight"
															size={14}
															className={isOpen ? "is-open" : undefined}
														/>
														{title || <span className="muted">No title</span>}
													</button>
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
													<NotificationStatus item={n} />
												</td>
												<td>
													<TimeDisplay value={n.createdAt} />
												</td>
											</tr>
											{isOpen && (
												<tr>
													<td colSpan={5} className="tp-inspector-cell">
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
						className="tp-btn"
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

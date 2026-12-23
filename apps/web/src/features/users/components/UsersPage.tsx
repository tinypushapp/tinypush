import { type FormEvent, useState } from "react";
import { Link } from "react-router";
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
import { readFormValues } from "../../../lib/form.ts";
import {
	formatSendFlash,
	SendNotificationPanel,
} from "../../notifications/components/SendNotificationPanel.tsx";
import { useProjectId } from "../../projects/index.ts";
import { useProjectPresence } from "../../stats/index.ts";
import { StatusDot } from "../../system/index.ts";
import { useProjectUsers } from "../hooks/useProjectUsers.ts";
import { OnlineNowCard } from "./OnlineNowCard.tsx";
import "../users.css";

export function UsersPage() {
	const projectId = useProjectId();
	const f = useFilters();
	const [search, setSearch] = useState("");
	const [selected, setSelected] = useState<Set<string>>(new Set());
	const [sendTo, setSendTo] = useState<string[] | null>(null);
	const [flash, setFlash] = useState<{
		message: string;
		userId?: string;
	} | null>(null);

	const presence = useProjectPresence(projectId);
	const { userId: _, ...filters } = f.query;
	const query = { limit: 50, ...filters, ...(search && { search }) };
	const list = useProjectUsers(projectId, query);

	const users = list.data?.pages.flatMap((p) => p.data) ?? [];
	const allSelected =
		users.length > 0 && users.every((u) => selected.has(u.userId));

	function toggle(id: string) {
		const next = new Set(selected);
		if (next.has(id)) next.delete(id);
		else next.add(id);
		setSelected(next);
	}

	function handleSearch(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		setSearch(readFormValues(e.currentTarget).search?.trim() ?? "");
	}

	function openSend(ids: string[]) {
		setFlash(null);
		setSendTo(ids);
	}

	return (
		<div className="tp-page">
			<OnlineNowCard presence={presence.data} onSend={(id) => openSend([id])} />

			<div className="tp-users-toolbar">
				<FilterBar />
				<form className="tp-search" onSubmit={handleSearch}>
					<Icon name="search" size={15} />
					<input
						name="search"
						type="search"
						className="tp-input"
						placeholder="User ID starts with…"
						aria-label="Search by the start of the user ID"
						defaultValue={search}
						onChange={(e) => {
							if (!e.target.value) setSearch("");
						}}
					/>
				</form>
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
				open={!!sendTo}
				onClose={() => setSendTo(null)}
				variant="drawer"
				title="Send notification"
				description="Saved to the user’s inbox and shown live in every tab they have open."
			>
				<SendNotificationPanel
					projectId={projectId}
					userIds={sendTo ?? []}
					onDone={(sent, recipients, webPush) => {
						setSendTo(null);
						if (sent) {
							setFlash({
								message: formatSendFlash(sent, webPush),
								userId: recipients?.[0],
							});
							setSelected(new Set());
						}
					}}
				/>
			</Dialog>

			<ErrorBanner error={list.error} onRetry={() => void list.refetch()} />

			{list.isLoading ? (
				<SkeletonTable rows={8} columns={5} />
			) : list.isSuccess && users.length === 0 ? (
				<EmptyState
					title={
						search ? `No users matching “${search}”` : "No users in this range"
					}
					description="Users appear here once you send them a notification."
				/>
			) : (
				users.length > 0 && (
					<div className="tp-table-wrap">
						<table className="tp-table">
							<thead>
								<tr>
									<th className="is-check">
										<input
											type="checkbox"
											aria-label="Select all users"
											checked={allSelected}
											onChange={() =>
												setSelected(
													allSelected
														? new Set()
														: new Set(users.map((u) => u.userId)),
												)
											}
										/>
									</th>
									<th>User ID</th>
									<th className="is-num">Sent</th>
									<th className="is-num">Unread</th>
									<th>Last notified</th>
									<th className="is-right" aria-label="Actions" />
								</tr>
							</thead>
							<tbody>
								{users.map((u) => (
									<tr
										key={u.userId}
										className={selected.has(u.userId) ? "is-selected" : ""}
									>
										<td className="is-check">
											<input
												type="checkbox"
												aria-label={`Select ${u.userId}`}
												checked={selected.has(u.userId)}
												onChange={() => toggle(u.userId)}
											/>
										</td>
										<td>
											<span className="tp-user-cell">
												{presence.online.has(u.userId) && (
													<StatusDot status="ok" />
												)}
												<code className="tp-mono">{u.userId}</code>
											</span>
										</td>
										<td className="is-num">{u.sent.toLocaleString()}</td>
										<td className="is-num">{u.unread.toLocaleString()}</td>
										<td>
											<TimeDisplay value={u.lastSentAt} relative />
										</td>
										<td className="is-right">
											<div className="tp-row-actions">
												<Link
													className="tp-btn tp-btn-sm"
													to={`../testbed?userId=${encodeURIComponent(u.userId)}`}
													target="_blank"
													rel="noopener noreferrer"
												>
													Open inbox
												</Link>
												<Link
													className="tp-btn tp-btn-sm"
													to={`../notifications?userId=${encodeURIComponent(u.userId)}&range=${f.range}`}
												>
													History
												</Link>
												<button
													type="button"
													className="tp-btn tp-btn-sm"
													onClick={() => openSend([u.userId])}
												>
													Send
												</button>
											</div>
										</td>
									</tr>
								))}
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

			{selected.size > 0 && (
				<div className="tp-selection-bar" role="status">
					<span>
						{selected.size} user{selected.size === 1 ? "" : "s"} selected
					</span>
					<button
						type="button"
						className="tp-btn tp-btn-sm"
						onClick={() => setSelected(new Set())}
					>
						Clear
					</button>
					<button
						type="button"
						className="tp-btn tp-btn-accent tp-btn-sm"
						onClick={() => openSend([...selected])}
					>
						Send notification
					</button>
				</div>
			)}
		</div>
	);
}

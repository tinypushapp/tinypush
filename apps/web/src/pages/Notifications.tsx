import { useInfiniteQuery } from "@tanstack/react-query";
import { listProjectNotifications } from "@tinypush/sdk";
import { Fragment, useState } from "react";
import { unwrap } from "../api.ts";
import { Empty, ErrorText, Time } from "../components.tsx";
import { FilterBar, useFilters } from "../filters.tsx";
import { SendForm } from "../ui/SendForm.tsx";
import { useProjectId } from "./ProjectLayout.tsx";

export function Notifications() {
	const projectId = useProjectId();
	const f = useFilters();
	const [open, setOpen] = useState<string | null>(null);
	const [showSend, setShowSend] = useState(false);
	const [flash, setFlash] = useState<string | null>(null);

	const query = { limit: 25, ...f.query };
	const list = useInfiniteQuery({
		queryKey: ["notifications", projectId, query],
		queryFn: ({ pageParam }) =>
			unwrap(
				listProjectNotifications({
					path: { projectId },
					query: pageParam ? { ...query, cursor: pageParam } : query,
				}),
			),
		initialPageParam: "",
		getNextPageParam: (last) => last.nextCursor ?? undefined,
	});
	const rows = list.data?.pages.flatMap((p) => p.data) ?? [];
	const filtered = !!(f.category || f.userId);

	return (
		<>
			<div className="row between tight">
				<FilterBar showUser />
				<button
					type="button"
					onClick={() => {
						setFlash(null);
						setShowSend(!showSend);
					}}
				>
					{showSend ? "Close" : "Send notification"}
				</button>
			</div>

			{flash && <p className="notice">{flash}</p>}
			{showSend && (
				<SendForm
					projectId={projectId}
					userIds={f.userId ? [f.userId] : []}
					onDone={(sent) => {
						setShowSend(false);
						if (sent)
							setFlash(`Sent ${sent} notification${sent === 1 ? "" : "s"}.`);
					}}
				/>
			)}

			<ErrorText error={list.error} />
			{list.isSuccess && rows.length === 0 && (
				<Empty>
					No notifications {filtered ? "match these filters" : "in this range"}.
				</Empty>
			)}
			{rows.length > 0 && (
				<table>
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
						{rows.map((n) => (
							<Fragment key={n.id}>
								<tr
									className="clickable"
									onClick={() => setOpen(open === n.id ? null : n.id)}
								>
									<td>
										<Time value={n.createdAt} />
									</td>
									<td>
										<code>{n.userId}</code>
									</td>
									<td>{n.category ?? <span className="muted">—</span>}</td>
									<td>
										{String((n.payload as { title?: unknown })?.title ?? "")}
									</td>
									<td>
										{n.archivedAt
											? "Archived"
											: n.readAt
												? "Read"
												: n.seenAt
													? "Viewed"
													: "Sent"}
									</td>
								</tr>
								{open === n.id && (
									<tr className="details">
										<td colSpan={5}>
											<dl>
												<dt>ID</dt>
												<dd>
													<code>{n.id}</code>
												</dd>
												<dt>Viewed</dt>
												<dd>
													<Time value={n.seenAt} />
												</dd>
												<dt>Read</dt>
												<dd>
													<Time value={n.readAt} />
												</dd>
												<dt>Archived</dt>
												<dd>
													<Time value={n.archivedAt} />
												</dd>
												<dt>Payload</dt>
												<dd>
													<pre>{JSON.stringify(n.payload, null, 2)}</pre>
												</dd>
												<dt>Metadata</dt>
												<dd>
													<pre>{JSON.stringify(n.metadata, null, 2)}</pre>
												</dd>
											</dl>
										</td>
									</tr>
								)}
							</Fragment>
						))}
					</tbody>
				</table>
			)}
			{list.hasNextPage && (
				<button
					type="button"
					className="secondary load-more"
					disabled={list.isFetchingNextPage}
					onClick={() => list.fetchNextPage()}
				>
					Load more
				</button>
			)}
		</>
	);
}

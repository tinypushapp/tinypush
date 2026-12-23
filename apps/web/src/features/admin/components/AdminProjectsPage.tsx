import { useState } from "react";
import { TimeDisplay } from "../../../components/shared/index.ts";
import { useAdminMutations, useAdminProjects } from "../hooks/useAdmin.ts";
import { ConfirmDeleteDialog } from "./ConfirmDeleteDialog.tsx";
import { ListStates } from "./ListStates.tsx";
import { SearchBox } from "./SearchBox.tsx";

export function AdminProjectsPage() {
	const [search, setSearch] = useState("");
	const list = useAdminProjects(search);
	const { deleteProject } = useAdminMutations();
	const [target, setTarget] = useState<{ id: string; name: string } | null>(
		null,
	);
	const rows = list.data?.pages.flatMap((p) => p.data) ?? [];

	return (
		<>
			<SearchBox
				placeholder="Search project, organization or exact project ID"
				value={search}
				onChange={setSearch}
			/>
			<ListStates
				isLoading={list.isLoading}
				error={list.error}
				onRetry={() => void list.refetch()}
				isEmpty={rows.length === 0}
				emptyTitle={search ? `No projects match “${search}”` : "No projects"}
				hasNextPage={list.hasNextPage}
				isFetchingNextPage={list.isFetchingNextPage}
				onLoadMore={() => void list.fetchNextPage()}
			>
				<table className="tp-table">
					<thead>
						<tr>
							<th>Project</th>
							<th>Organization</th>
							<th className="is-num">Keys</th>
							<th className="is-num">Sent 24h</th>
							<th>Last notification</th>
							<th>Created</th>
							<th className="is-right" aria-label="Actions" />
						</tr>
					</thead>
					<tbody>
						{rows.map((p) => (
							<tr key={p.id}>
								<td>
									<div className="tp-admin-cell">
										<strong>{p.name}</strong>
										<code className="tp-mono muted">{p.id}</code>
									</div>
								</td>
								<td>
									{p.organizationName}{" "}
									{p.organizationSuspended && (
										<span className="tp-pill is-danger">Suspended</span>
									)}
								</td>
								<td className="is-num">{p.activeApiKeys}</td>
								<td className="is-num">{p.sentLast24h.toLocaleString()}</td>
								<td>
									<TimeDisplay value={p.lastNotificationAt} relative />
								</td>
								<td>
									<TimeDisplay value={p.createdAt} />
								</td>
								<td className="is-right">
									<button
										type="button"
										className="tp-btn tp-btn-danger tp-btn-sm"
										onClick={() => setTarget({ id: p.id, name: p.name })}
									>
										Delete
									</button>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</ListStates>
			<ConfirmDeleteDialog
				target={target}
				kind="project"
				consequence="Deletes the project with its API keys, notifications and push subscriptions. Its owners are not notified. This cannot be undone."
				isPending={deleteProject.isPending}
				error={deleteProject.error}
				onClose={() => {
					setTarget(null);
					deleteProject.reset();
				}}
				onConfirm={(id) =>
					deleteProject.mutate(id, { onSuccess: () => setTarget(null) })
				}
			/>
		</>
	);
}

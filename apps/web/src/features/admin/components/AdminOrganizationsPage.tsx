import { useState } from "react";
import { ErrorBanner, TimeDisplay } from "../../../components/shared/index.ts";
import { useAdminMutations, useAdminOrganizations } from "../hooks/useAdmin.ts";
import { useCurrentUser } from "../hooks/useCurrentUser.ts";
import type { OrgStatus } from "../services/admin.service.ts";
import { ConfirmDeleteDialog } from "./ConfirmDeleteDialog.tsx";
import { ListStates } from "./ListStates.tsx";
import { SuspendDialog } from "./SuspendDialog.tsx";

const STATUSES: { value: OrgStatus | undefined; label: string }[] = [
	{ value: undefined, label: "All" },
	{ value: "active", label: "Active" },
	{ value: "suspended", label: "Suspended" },
];

import { SearchBox } from "./SearchBox.tsx";

export function AdminOrganizationsPage() {
	const [search, setSearch] = useState("");
	const [status, setStatus] = useState<OrgStatus | undefined>();
	const list = useAdminOrganizations(search, status);
	const { deleteOrganization, suspendOrganization, unsuspendOrganization } =
		useAdminMutations();
	const [suspendTarget, setSuspendTarget] = useState<{
		id: string;
		name: string;
	} | null>(null);
	const me = useCurrentUser();
	const [target, setTarget] = useState<{ id: string; name: string } | null>(
		null,
	);
	const rows = list.data?.pages.flatMap((p) => p.data) ?? [];

	return (
		<>
			<div className="tp-admin-logbar">
				<fieldset className="tp-segmented" aria-label="Status">
					{STATUSES.map((st) => (
						<button
							key={st.label}
							type="button"
							className={status === st.value ? "is-active" : ""}
							onClick={() => setStatus(st.value)}
						>
							{st.label}
						</button>
					))}
				</fieldset>
				<SearchBox
					placeholder="Search organization name or member email"
					value={search}
					onChange={setSearch}
				/>
			</div>
			<ErrorBanner error={unsuspendOrganization.error} />
			<ListStates
				isLoading={list.isLoading}
				error={list.error}
				onRetry={() => void list.refetch()}
				isEmpty={rows.length === 0}
				emptyTitle={
					search ? `No organizations match “${search}”` : "No organizations"
				}
				hasNextPage={list.hasNextPage}
				isFetchingNextPage={list.isFetchingNextPage}
				onLoadMore={() => void list.fetchNextPage()}
			>
				<table className="tp-table">
					<thead>
						<tr>
							<th>Organization</th>
							<th>Owner</th>
							<th className="is-num">Users</th>
							<th className="is-num">Projects</th>
							<th className="is-num">Sent 24h</th>
							<th>Created</th>
							<th className="is-right">Actions</th>
						</tr>
					</thead>
					<tbody>
						{rows.map((o) => (
							<tr key={o.id}>
								<td>
									<div className="tp-admin-cell">
										<strong>
											{o.name}{" "}
											{o.suspendedAt && (
												<span
													className="tp-pill is-danger"
													title={o.suspendedReason ?? undefined}
												>
													Suspended
												</span>
											)}
										</strong>
										<code className="tp-mono muted">{o.id}</code>
									</div>
								</td>
								<td className="tp-mono">{o.ownerEmail ?? "—"}</td>
								<td className="is-num">{o.users}</td>
								<td className="is-num">{o.projects}</td>
								<td className="is-num">{o.sentLast24h.toLocaleString()}</td>
								<td>
									<TimeDisplay value={o.createdAt} />
								</td>
								<td className="is-right tp-admin-actions">
									{o.suspendedAt ? (
										<button
											type="button"
											className="tp-btn tp-btn-secondary tp-btn-sm"
											disabled={unsuspendOrganization.isPending}
											onClick={() => unsuspendOrganization.mutate(o.id)}
										>
											Reinstate
										</button>
									) : (
										<button
											type="button"
											className="tp-btn tp-btn-secondary tp-btn-sm"
											disabled={o.id === me.data?.organizationId}
											onClick={() =>
												setSuspendTarget({ id: o.id, name: o.name })
											}
										>
											Suspend
										</button>
									)}
									<button
										type="button"
										className="tp-btn tp-btn-ghost tp-btn-sm is-danger-text"
										disabled={o.id === me.data?.organizationId}
										title={
											o.id === me.data?.organizationId
												? "This is your organization"
												: undefined
										}
										onClick={() => setTarget({ id: o.id, name: o.name })}
									>
										Delete
									</button>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</ListStates>
			<SuspendDialog
				target={suspendTarget}
				isPending={suspendOrganization.isPending}
				error={suspendOrganization.error}
				onClose={() => {
					setSuspendTarget(null);
					suspendOrganization.reset();
				}}
				onConfirm={(id, reason) =>
					suspendOrganization.mutate(
						{ id, ...(reason && { reason }) },
						{ onSuccess: () => setSuspendTarget(null) },
					)
				}
			/>
			<ConfirmDeleteDialog
				target={target}
				kind="organization"
				consequence="Deletes the organization with all of its users, projects, API keys and notifications. This cannot be undone."
				isPending={deleteOrganization.isPending}
				error={deleteOrganization.error}
				onClose={() => {
					setTarget(null);
					deleteOrganization.reset();
				}}
				onConfirm={(id) =>
					deleteOrganization.mutate(id, { onSuccess: () => setTarget(null) })
				}
			/>
		</>
	);
}

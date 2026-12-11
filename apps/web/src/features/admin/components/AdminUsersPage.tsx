import { useState } from "react";
import { ErrorBanner, TimeDisplay } from "../../../components/shared/index.ts";
import { useAdminMutations, useAdminUsers } from "../hooks/useAdmin.ts";
import { useCurrentUser } from "../hooks/useCurrentUser.ts";
import { ListStates } from "./ListStates.tsx";
import { SearchBox } from "./SearchBox.tsx";

export function AdminUsersPage() {
	const [search, setSearch] = useState("");
	const list = useAdminUsers(search);
	const { setRole } = useAdminMutations();
	const me = useCurrentUser();
	const rows = list.data?.pages.flatMap((p) => p.data) ?? [];

	return (
		<>
			<SearchBox
				placeholder="Search email or organization"
				value={search}
				onChange={setSearch}
			/>
			<ErrorBanner error={setRole.error} />
			<ListStates
				isLoading={list.isLoading}
				error={list.error}
				onRetry={() => void list.refetch()}
				isEmpty={rows.length === 0}
				emptyTitle={search ? `No users match “${search}”` : "No users"}
				hasNextPage={list.hasNextPage}
				isFetchingNextPage={list.isFetchingNextPage}
				onLoadMore={() => void list.fetchNextPage()}
			>
				<table className="tp-table">
					<thead>
						<tr>
							<th>Email</th>
							<th>Organization</th>
							<th>Role</th>
							<th>Joined</th>
							<th className="is-right">Actions</th>
						</tr>
					</thead>
					<tbody>
						{rows.map((u) => {
							const isSelf = u.id === me.data?.id;
							return (
								<tr key={u.id}>
									<td className="tp-mono">{u.email}</td>
									<td>{u.organizationName}</td>
									<td>
										{u.isSuperAdmin ? (
											<span className="tp-pill is-dark">Super admin</span>
										) : (
											<span className="tp-pill">Member</span>
										)}
									</td>
									<td>
										<TimeDisplay value={u.createdAt} />
									</td>
									<td className="is-right">
										{!isSelf && (
											<button
												type="button"
												className="tp-btn tp-btn-secondary tp-btn-sm"
												disabled={setRole.isPending}
												onClick={() =>
													setRole.mutate({
														id: u.id,
														role: u.role === "admin" ? "member" : "admin",
													})
												}
											>
												{u.role === "admin" ? "Revoke admin" : "Make admin"}
											</button>
										)}
									</td>
								</tr>
							);
						})}
					</tbody>
				</table>
			</ListStates>
		</>
	);
}

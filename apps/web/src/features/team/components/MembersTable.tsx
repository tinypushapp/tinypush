import { TimeDisplay } from "../../../components/shared/index.ts";
import type { Member, OrgRole } from "../services/team.service.ts";

interface MembersTableProps {
	members: Member[];
	currentUserId: string;
	isOwner: boolean;
	ownerCount: number;
	isUpdating: boolean;
	onChangeRole: (userId: string, role: OrgRole) => void;
	onRemove: (member: Member) => void;
}

export function MembersTable({
	members,
	currentUserId,
	isOwner,
	ownerCount,
	isUpdating,
	onChangeRole,
	onRemove,
}: MembersTableProps) {
	return (
		<div className="tp-table-wrap">
			<table className="tp-table">
				<thead>
					<tr>
						<th>Member</th>
						<th>Role</th>
						<th>Joined</th>
						<th className="is-right" aria-label="Actions" />
					</tr>
				</thead>
				<tbody>
					{members.map((m) => {
						const isSelf = m.userId === currentUserId;
						// The organization must keep an owner.
						const isLastOwner = m.role === "owner" && ownerCount === 1;
						return (
							<tr key={m.userId}>
								<td>
									<div className="tp-team-person">
										<span>
											{m.name ?? m.email}
											{isSelf && <span className="muted"> (you)</span>}
										</span>
										{m.name && <span className="small muted">{m.email}</span>}
									</div>
								</td>
								<td>
									{isOwner && !isLastOwner ? (
										<select
											className="tp-select tp-team-role"
											aria-label={`Role of ${m.email}`}
											value={m.role}
											disabled={isUpdating}
											onChange={(e) =>
												onChangeRole(
													m.userId,
													e.target.value === "owner" ? "owner" : "member",
												)
											}
										>
											<option value="member">Member</option>
											<option value="owner">Owner</option>
										</select>
									) : m.role === "owner" ? (
										"Owner"
									) : (
										"Member"
									)}
								</td>
								<td>
									<TimeDisplay value={m.joinedAt} />
								</td>
								<td className="is-right">
									{!isLastOwner && (isSelf || isOwner) && (
										<button
											type="button"
											className="tp-btn tp-btn-ghost tp-btn-sm"
											onClick={() => onRemove(m)}
										>
											{isSelf ? "Leave" : "Remove"}
										</button>
									)}
								</td>
							</tr>
						);
					})}
				</tbody>
			</table>
		</div>
	);
}

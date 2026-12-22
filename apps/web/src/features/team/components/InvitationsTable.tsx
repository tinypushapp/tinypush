import { TimeDisplay } from "../../../components/shared/index.ts";
import type { Invitation } from "../services/team.service.ts";

interface InvitationsTableProps {
	invitations: Invitation[];
	isPending: boolean;
	onResend: (invitation: Invitation) => void;
	onCancel: (invitation: Invitation) => void;
}

export function InvitationsTable({
	invitations,
	isPending,
	onResend,
	onCancel,
}: InvitationsTableProps) {
	return (
		<div className="tp-table-wrap">
			<table className="tp-table">
				<thead>
					<tr>
						<th>Invited</th>
						<th>Role</th>
						<th>Expires</th>
						<th className="is-right" aria-label="Actions" />
					</tr>
				</thead>
				<tbody>
					{invitations.map((i) => (
						<tr key={i.id}>
							<td>{i.email}</td>
							<td>{i.role === "owner" ? "Owner" : "Member"}</td>
							<td>
								{i.expired ? (
									<span className="tp-pill">Expired</span>
								) : (
									<TimeDisplay value={i.expiresAt} />
								)}
							</td>
							<td className="is-right">
								<button
									type="button"
									className="tp-btn tp-btn-ghost tp-btn-sm"
									disabled={isPending}
									onClick={() => onResend(i)}
								>
									Resend
								</button>
								<button
									type="button"
									className="tp-btn tp-btn-ghost tp-btn-sm"
									disabled={isPending}
									onClick={() => onCancel(i)}
								>
									Cancel
								</button>
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

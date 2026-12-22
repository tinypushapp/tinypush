import type { OrganizationSummary } from "../../features/team/index.ts";

interface SuspendedNoticeProps {
	orgName: string | undefined;
	reason: string | null | undefined;
	organizations: OrganizationSummary[];
	onSwitch: (organizationId: string) => void;
	onLogout: () => void;
}

/** Shown instead of the dashboard while the organization is suspended. */
export function SuspendedNotice({
	orgName,
	reason,
	organizations,
	onSwitch,
	onLogout,
}: SuspendedNoticeProps) {
	return (
		<div className="tp-suspended">
			<div className="tp-suspended-card">
				<span className="tp-pill is-danger">Suspended</span>
				<h1>{orgName ?? "This organization"} is suspended</h1>
				<p>
					API keys, inbox streams and the dashboard are paused. Your data is
					kept and everything resumes once the suspension is lifted.
				</p>
				{reason && (
					<p className="tp-suspended-reason">
						<strong>Reason:</strong> {reason}
					</p>
				)}
				<p className="muted small">
					Contact support to appeal or ask for details.
				</p>
				{organizations.length > 1 && (
					<label className="tp-field">
						<span className="tp-label">Open another organization</span>
						<select
							className="tp-select"
							value=""
							onChange={(e) => onSwitch(e.target.value)}
						>
							<option value="" disabled>
								Choose...
							</option>
							{organizations.map((o) => (
								<option key={o.id} value={o.id}>
									{o.name}
								</option>
							))}
						</select>
					</label>
				)}
				<button type="button" className="tp-btn" onClick={onLogout}>
					Log out
				</button>
			</div>
		</div>
	);
}

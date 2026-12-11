interface SuspendedNoticeProps {
	orgName: string | undefined;
	reason: string | null | undefined;
	onLogout: () => void;
}

/** Shown instead of the dashboard while the organization is suspended. */
export function SuspendedNotice({
	orgName,
	reason,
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
				<button type="button" className="tp-btn" onClick={onLogout}>
					Log out
				</button>
			</div>
		</div>
	);
}

import { type HealthStatus, STATUS_LABELS } from "../utils/formatters.ts";

export function StatusDot({ status }: { status: HealthStatus }) {
	return (
		<span
			className={`status-dot ${status}`}
			role="img"
			aria-label={STATUS_LABELS[status]}
			title={STATUS_LABELS[status]}
		/>
	);
}

export function StatusBadge({ status }: { status: HealthStatus }) {
	return (
		<span className={`tp-status-badge is-${status}`}>
			<StatusDot status={status} />
			<span>{STATUS_LABELS[status]}</span>
		</span>
	);
}

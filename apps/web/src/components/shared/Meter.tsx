interface MeterProps {
	label: string;
	value: number;
	max: number;
}

/** Progress towards a limit. Turns amber at 80% and red once it is reached. */
export function Meter({ label, value, max }: MeterProps) {
	const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
	const tone = pct >= 100 ? "is-full" : pct >= 80 ? "is-warn" : "";
	return (
		<div
			className={`tp-meter ${tone}`}
			role="progressbar"
			aria-label={label}
			aria-valuenow={value}
			aria-valuemin={0}
			aria-valuemax={max}
		>
			<span style={{ width: `${pct}%` }} />
		</div>
	);
}

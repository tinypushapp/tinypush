interface TimeDisplayProps {
	value: string | null | undefined;
}

export function TimeDisplay({ value }: TimeDisplayProps) {
	if (!value) return <span className="muted">—</span>;
	const d = new Date(value);
	return (
		<time className="tp-mono" title={d.toISOString()}>
			{d.toLocaleString()}
		</time>
	);
}

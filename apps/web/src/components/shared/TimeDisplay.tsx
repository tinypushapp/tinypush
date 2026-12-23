import { relativeTime, shortDateTime } from "../../lib/time.ts";

interface TimeDisplayProps {
	value: string | null | undefined;
	/** Shows "5 min. ago" instead of the date. */
	relative?: boolean;
}

/** The exact local time, to the second, is in the tooltip. */
export function TimeDisplay({ value, relative = false }: TimeDisplayProps) {
	if (!value) return <span className="muted">—</span>;
	return (
		<time
			className="tp-time"
			dateTime={value}
			title={new Date(value).toLocaleString()}
		>
			{relative ? relativeTime(value) : shortDateTime(value)}
		</time>
	);
}

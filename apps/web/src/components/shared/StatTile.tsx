import type { ReactNode } from "react";
import { Link } from "react-router";
import { Meter } from "./Meter.tsx";

interface StatTileProps {
	label: string;
	value: number | string;
	note?: ReactNode;
	/** Shown before the label, e.g. a status dot. */
	marker?: ReactNode;
	/** Plan limit: adds "/ limit" and a meter. */
	limit?: number | null;
	to?: string;
}

const format = (v: number | string) =>
	typeof v === "number" ? v.toLocaleString() : v;

export function StatTile({
	label,
	value,
	note,
	marker,
	limit,
	to,
}: StatTileProps) {
	const body = (
		<>
			<span className="tp-stat-label">
				{marker}
				{label}
			</span>
			<span className="tp-stat-value">
				{format(value)}
				{!!limit && <small>/ {format(limit)}</small>}
			</span>
			{!!limit && typeof value === "number" && (
				<Meter label={label} value={value} max={limit} />
			)}
			{note && <span className="tp-stat-note">{note}</span>}
		</>
	);
	return to ? (
		<Link to={to} className="tp-stat-tile">
			{body}
		</Link>
	) : (
		<article className="tp-stat-tile">{body}</article>
	);
}

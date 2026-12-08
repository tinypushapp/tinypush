import { useState } from "react";
import { daysBetween, parseDay } from "../filters.tsx";

export interface DayStat {
	date: string;
	sent: number;
	seen: number;
	read: number;
	archived: number;
}

const fmtDay = (
	key: string,
	opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" },
) => parseDay(key).toLocaleDateString(undefined, opts);

/** Rounds the axis max up to a readable number (1, 2, 5 × 10^n). */
function niceMax(v: number) {
	if (v <= 4) return 4;
	const p = 10 ** Math.floor(Math.log10(v));
	return ([1, 2, 5, 10].find((m) => m * p >= v) ?? 10) * p;
}

/**
 * Daily "sent" columns (one series, so no legend). Missing days are filled with
 * zero. Hover/focus a column for the day's sent / viewed / read counts.
 */
export function DailyChart({
	daily,
	start,
	end,
}: {
	daily: DayStat[];
	start?: Date;
	end: Date;
}) {
	const [active, setActive] = useState<number | null>(null);
	const byDate = new Map(daily.map((d) => [d.date, d]));
	const first = start ?? (daily[0] ? parseDay(daily[0].date) : end);
	const days = daysBetween(first, end).map(
		(date) =>
			byDate.get(date) ?? { date, sent: 0, seen: 0, read: 0, archived: 0 },
	);
	const max = niceMax(Math.max(0, ...days.map((d) => d.sent)));
	const ticks = [max, max / 2, 0];
	const hovered = active === null ? undefined : days[active];

	return (
		<figure className="chart">
			<figcaption className="chart-title">Sent per day</figcaption>
			<div className="chart-body">
				<div className="chart-yaxis" aria-hidden>
					{ticks.map((t) => (
						<span key={t}>{t.toLocaleString()}</span>
					))}
				</div>
				<div className="chart-plot">
					{ticks.map((t) => (
						<div
							key={t}
							className="chart-grid"
							style={{ bottom: `${(t / max) * 100}%` }}
						/>
					))}
					<div className="chart-bars">
						{days.map((d, i) => (
							<button
								type="button"
								key={d.date}
								className="chart-slot"
								aria-label={`${fmtDay(d.date)}: ${d.sent} sent, ${d.seen} viewed, ${d.read} read`}
								onMouseEnter={() => setActive(i)}
								onMouseLeave={() => setActive(null)}
								onFocus={() => setActive(i)}
								onBlur={() => setActive(null)}
							>
								<span
									className="chart-bar"
									style={{ height: `${(d.sent / max) * 100}%` }}
								/>
							</button>
						))}
					</div>
					{hovered && active !== null && (
						<div
							className="chart-tooltip"
							style={{ left: `${((active + 0.5) / days.length) * 100}%` }}
							role="status"
						>
							<strong>
								{fmtDay(hovered.date, {
									weekday: "short",
									month: "short",
									day: "numeric",
								})}
							</strong>
							<span>
								<i className="swatch" /> Sent{" "}
								<b>{hovered.sent.toLocaleString()}</b>
							</span>
							<span>
								Viewed <b>{hovered.seen.toLocaleString()}</b>
							</span>
							<span>
								Read <b>{hovered.read.toLocaleString()}</b>
							</span>
						</div>
					)}
				</div>
			</div>
			<div className="chart-xaxis" aria-hidden>
				<span>{days[0] && fmtDay(days[0].date)}</span>
				<span>
					{days.length > 2 &&
						fmtDay(days[Math.floor(days.length / 2)]?.date ?? "")}
				</span>
				<span>{days.length > 1 && fmtDay(days.at(-1)?.date ?? "")}</span>
			</div>
			<details className="chart-table">
				<summary>Show as table</summary>
				<table>
					<thead>
						<tr>
							<th>Day</th>
							<th className="num">Sent</th>
							<th className="num">Viewed</th>
							<th className="num">Read</th>
							<th className="num">Archived</th>
						</tr>
					</thead>
					<tbody>
						{days
							.filter((d) => d.sent > 0)
							.map((d) => (
								<tr key={d.date}>
									<td>
										{fmtDay(d.date, {
											year: "numeric",
											month: "short",
											day: "numeric",
										})}
									</td>
									<td className="num">{d.sent}</td>
									<td className="num">{d.seen}</td>
									<td className="num">{d.read}</td>
									<td className="num">{d.archived}</td>
								</tr>
							))}
					</tbody>
				</table>
			</details>
		</figure>
	);
}

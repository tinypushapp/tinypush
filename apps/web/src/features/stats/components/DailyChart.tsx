import { useState } from "react";
import { daysBetween, parseDay, timeZone } from "../../../hooks/useFilters.ts";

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

function niceMax(v: number) {
	if (v <= 4) return 4;
	const p = 10 ** Math.floor(Math.log10(v));
	return ([1, 2, 5, 10].find((m) => m * p >= v) ?? 10) * p;
}

interface DailyChartProps {
	daily: DayStat[];
	start?: Date;
	end: Date;
}

export function DailyChart({ daily, start, end }: DailyChartProps) {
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
		<figure className="tp-chart-card">
			<div className="tp-chart-head">
				<figcaption className="tp-chart-title">
					Daily notifications sent
				</figcaption>
				<span className="tp-chart-tz">{timeZone}</span>
			</div>

			<div className="tp-chart-body">
				<div className="tp-chart-yaxis" aria-hidden="true">
					{ticks.map((t) => (
						<span key={t}>{t.toLocaleString()}</span>
					))}
				</div>

				<div className="tp-chart-plot">
					{ticks.map((t) => (
						<div
							key={t}
							className="tp-chart-grid"
							style={{ bottom: `${(t / max) * 100}%` }}
						/>
					))}

					<div className="tp-chart-bars">
						{days.map((d, i) => (
							<button
								type="button"
								key={d.date}
								className="tp-chart-slot"
								aria-label={`${fmtDay(d.date)}: ${d.sent} sent, ${d.seen} viewed, ${d.read} read`}
								onMouseEnter={() => setActive(i)}
								onMouseLeave={() => setActive(null)}
								onFocus={() => setActive(i)}
								onBlur={() => setActive(null)}
							>
								<span
									className="tp-chart-bar"
									style={{ height: `${(d.sent / max) * 100}%` }}
								/>
							</button>
						))}
					</div>

					{hovered && active !== null && (
						<div
							className="tp-chart-tooltip"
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
							<span>Sent: {hovered.sent.toLocaleString()}</span>
							<span>Viewed: {hovered.seen.toLocaleString()}</span>
							<span>Read: {hovered.read.toLocaleString()}</span>
						</div>
					)}
				</div>
			</div>

			<div className="tp-chart-xaxis" aria-hidden="true">
				<span>{days[0] && fmtDay(days[0].date)}</span>
				<span>
					{days.length > 2 &&
						fmtDay(days[Math.floor(days.length / 2)]?.date ?? "")}
				</span>
				<span>{days.length > 1 && fmtDay(days.at(-1)?.date ?? "")}</span>
			</div>

			<details className="tp-chart-details">
				<summary>View daily breakdown table</summary>
				<div className="tp-table-wrap" style={{ marginTop: 10 }}>
					<table className="tp-table">
						<thead>
							<tr>
								<th>Day</th>
								<th className="is-num">Sent</th>
								<th className="is-num">Viewed</th>
								<th className="is-num">Read</th>
								<th className="is-num">Archived</th>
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
										<td className="is-num">{d.sent}</td>
										<td className="is-num">{d.seen}</td>
										<td className="is-num">{d.read}</td>
										<td className="is-num">{d.archived}</td>
									</tr>
								))}
						</tbody>
					</table>
				</div>
			</details>
		</figure>
	);
}

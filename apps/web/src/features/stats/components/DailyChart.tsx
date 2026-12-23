import { BarChart, formatDay } from "../../../components/shared/index.ts";
import { daysBetween, parseDay, timeZone } from "../../../hooks/useFilters.ts";
import { type DayStat, toChartPoints } from "../utils.ts";

interface DailyChartProps {
	daily: DayStat[];
	start?: Date;
	end: Date;
}

export function DailyChart({ daily, start, end }: DailyChartProps) {
	const first = start ?? (daily[0] ? parseDay(daily[0].date) : end);

	return (
		<section className="tp-card">
			<div className="tp-card-head">
				<h2 className="tp-card-title">Sent per day</h2>
				<span className="muted small">{timeZone.replaceAll("_", " ")}</span>
			</div>

			<BarChart
				points={toChartPoints(daily, daysBetween(first, end))}
				valueLabel="Sent"
				height={220}
			/>

			<details className="tp-chart-details">
				<summary>Show as table</summary>
				<div className="tp-table-wrap">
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
							{daily.map((d) => (
								<tr key={d.date}>
									<td>
										{formatDay(d.date, {
											year: "numeric",
											month: "short",
											day: "numeric",
										})}
									</td>
									<td className="is-num">{d.sent.toLocaleString()}</td>
									<td className="is-num">{d.seen.toLocaleString()}</td>
									<td className="is-num">{d.read.toLocaleString()}</td>
									<td className="is-num">{d.archived.toLocaleString()}</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</details>
		</section>
	);
}

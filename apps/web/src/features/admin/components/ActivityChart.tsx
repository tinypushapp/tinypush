import { BarChart } from "../../../components/shared/index.ts";

interface Day {
	date: string;
	notifications: number;
	signups: number;
}

const sum = (values: number[]) => values.reduce((s, v) => s + v, 0);

/** Two charts, not one with two scales: sign-ups are far fewer than notifications. */
export function ActivityChart({ daily }: { daily: Day[] }) {
	const charts = [
		{
			title: "Notifications",
			points: daily.map((d) => ({ date: d.date, value: d.notifications })),
			height: 150,
		},
		{
			title: "Sign-ups",
			points: daily.map((d) => ({ date: d.date, value: d.signups })),
			height: 84,
		},
	];

	return (
		<section className="tp-card tp-admin-charts">
			{charts.map((c) => (
				<div key={c.title}>
					<div className="tp-card-head">
						<div>
							<h2 className="tp-card-title">{c.title}</h2>
							<p className="tp-card-desc">
								{sum(c.points.map((p) => p.value)).toLocaleString()} in the last{" "}
								{daily.length} days (UTC)
							</p>
						</div>
					</div>
					<BarChart points={c.points} valueLabel={c.title} height={c.height} />
				</div>
			))}
		</section>
	);
}

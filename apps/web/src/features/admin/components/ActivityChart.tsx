import { useState } from "react";

interface Day {
	date: string;
	notifications: number;
	signups: number;
}

const fmt = (date: string) =>
	new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {
		month: "short",
		day: "numeric",
		timeZone: "UTC",
	});

/** 30-day bars of notifications, with signups listed in the tooltip. */
export function ActivityChart({ daily }: { daily: Day[] }) {
	const [active, setActive] = useState<number | null>(null);
	const max = Math.max(1, ...daily.map((d) => d.notifications));
	const shown = active === null ? undefined : daily[active];
	const total = daily.reduce((s, d) => s + d.notifications, 0);
	const signups = daily.reduce((s, d) => s + d.signups, 0);

	return (
		<section className="tp-card">
			<div className="tp-card-head">
				<div>
					<h2 className="tp-card-title">Last 30 days</h2>
					<p className="tp-card-desc">
						{shown
							? `${fmt(shown.date)}: ${shown.notifications.toLocaleString()} notifications · ${shown.signups} signups`
							: `${total.toLocaleString()} notifications · ${signups} signups (UTC)`}
					</p>
				</div>
			</div>
			<div className="tp-admin-bars">
				{daily.map((d, i) => (
					<button
						type="button"
						key={d.date}
						className={`tp-admin-bar ${active === i ? "is-active" : ""}`}
						aria-label={`${d.date}: ${d.notifications} notifications, ${d.signups} signups`}
						onMouseEnter={() => setActive(i)}
						onMouseLeave={() => setActive(null)}
						onFocus={() => setActive(i)}
						onBlur={() => setActive(null)}
					>
						<span
							style={{
								height: `${Math.max(2, (d.notifications / max) * 100)}%`,
							}}
						/>
						{d.signups > 0 && <i className="tp-admin-signup-dot" />}
					</button>
				))}
			</div>
			<div className="tp-admin-bars-axis">
				<span>{daily[0] && fmt(daily[0].date)}</span>
				<span>Today</span>
			</div>
		</section>
	);
}

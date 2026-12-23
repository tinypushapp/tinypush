import { type KeyboardEvent, useRef, useState } from "react";

export interface BarChartPoint {
	/** YYYY-MM-DD */
	date: string;
	value: number;
	/** More rows for the tooltip. */
	details?: { label: string; value: number }[];
}

interface BarChartProps {
	points: BarChartPoint[];
	valueLabel: string;
	height?: number;
}

export const formatDay = (
	date: string,
	opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" },
) => new Date(`${date}T00:00:00`).toLocaleDateString(undefined, opts);

/** The next round number that halves cleanly, so the middle tick is whole. */
function niceMax(v: number) {
	if (v <= 4) return 4;
	const p = 10 ** Math.floor(Math.log10(v));
	return ([1, 2, 4, 6, 8, 10].find((m) => m * p >= v) ?? 10) * p;
}

/** Up to five evenly spaced dates, first and last included. */
function axisDates(points: BarChartPoint[]) {
	const n = Math.min(5, points.length);
	return Array.from(
		{ length: n },
		(_, i) =>
			points[n === 1 ? 0 : Math.round((i * (points.length - 1)) / (n - 1))]
				?.date ?? "",
	);
}

/** One bar per day. Arrow keys move between days once a bar has focus. */
export function BarChart({ points, valueLabel, height = 200 }: BarChartProps) {
	const [active, setActive] = useState<number | null>(null);
	const barsRef = useRef<HTMLDivElement>(null);
	const max = niceMax(Math.max(0, ...points.map((p) => p.value)));
	const ticks = [max, max / 2, 0];
	const shown = active === null ? undefined : points[active];
	// The tooltip slides from left- to right-aligned, so it never leaves the plot.
	const at = active === null ? 0 : ((active + 0.5) / points.length) * 100;

	function handleKeyDown(e: KeyboardEvent, i: number) {
		const next =
			e.key === "ArrowLeft" ? i - 1 : e.key === "ArrowRight" ? i + 1 : i;
		if (next === i) return;
		e.preventDefault();
		barsRef.current?.querySelectorAll("button")[next]?.focus();
	}

	return (
		<div className="tp-chart">
			<div className="tp-chart-body" style={{ height }}>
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
					<div className="tp-chart-bars" ref={barsRef}>
						{points.map((p, i) => (
							<button
								type="button"
								key={p.date}
								className={`tp-chart-slot ${active === i ? "is-active" : ""}`}
								aria-label={`${formatDay(p.date)}: ${p.value} ${valueLabel}`}
								tabIndex={i === (active ?? points.length - 1) ? 0 : -1}
								onKeyDown={(e) => handleKeyDown(e, i)}
								onMouseEnter={() => setActive(i)}
								onMouseLeave={() => setActive(null)}
								onFocus={() => setActive(i)}
								onBlur={() => setActive(null)}
							>
								{p.value > 0 && (
									<span
										className="tp-chart-bar"
										style={{ height: `max(2px, ${(p.value / max) * 100}%)` }}
									/>
								)}
							</button>
						))}
					</div>
					{shown && (
						<div
							className="tp-chart-tooltip"
							style={{ left: `${at}%`, transform: `translateX(-${at}%)` }}
						>
							<strong>
								{formatDay(shown.date, {
									weekday: "short",
									month: "short",
									day: "numeric",
								})}
							</strong>
							{[
								{ label: valueLabel, value: shown.value },
								...(shown.details ?? []),
							].map((d) => [
								<span key={d.label}>{d.label}</span>,
								<b key={`${d.label}-value`}>{d.value.toLocaleString()}</b>,
							])}
						</div>
					)}
				</div>
			</div>
			<div className="tp-chart-xaxis" aria-hidden="true">
				{axisDates(points).map((date) => (
					<span key={date}>{formatDay(date)}</span>
				))}
			</div>
		</div>
	);
}

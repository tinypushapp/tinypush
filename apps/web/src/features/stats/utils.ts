import type { BarChartPoint } from "../../components/shared/BarChart.tsx";

export interface DayStat {
	date: string;
	sent: number;
	seen: number;
	read: number;
	archived: number;
}

const EMPTY = { sent: 0, seen: 0, read: 0, archived: 0 };

/** The API leaves out days without notifications; the chart needs every day. */
export const fillDays = (daily: DayStat[], days: string[]): DayStat[] => {
	const byDate = new Map(daily.map((d) => [d.date, d]));
	return days.map((date) => byDate.get(date) ?? { date, ...EMPTY });
};

export const toChartPoints = (
	daily: DayStat[],
	days: string[],
): BarChartPoint[] =>
	fillDays(daily, days).map((d) => ({
		date: d.date,
		value: d.sent,
		details: [
			{ label: "Viewed", value: d.seen },
			{ label: "Read", value: d.read },
		],
	}));

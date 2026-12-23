import { useMemo } from "react";
import { useSearchParams } from "react-router";

export const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

const RANGES = { "7d": 7, "30d": 30, "90d": 90 } as const;
export type FilterRange = keyof typeof RANGES | "all" | "custom";

export const dayKey = (d: Date) =>
	`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const startOfDay = (d: Date) =>
	new Date(d.getFullYear(), d.getMonth(), d.getDate());

const addDays = (d: Date, n: number) =>
	new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export function parseDay(s: string): Date {
	const [y, m, d] = s.split("-").map(Number);
	return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

export function daysBetween(start: Date, end: Date): string[] {
	const out: string[] = [];
	for (let d = new Date(start); d <= end; d = addDays(d, 1)) {
		out.push(dayKey(d));
	}
	return out;
}

/** The last `n` calendar days, today included. */
export function lastDays(n: number) {
	const end = startOfDay(new Date());
	return { start: addDays(end, 1 - n), end };
}

/**
 * URL-synced filter state (?range=30d&category=comment&userId=u1).
 */
export function useFilters() {
	const [params, setParams] = useSearchParams();
	const range = (params.get("range") ?? "30d") as FilterRange;
	const category = params.get("category") ?? "";
	const userId = params.get("userId") ?? "";
	const fromDay = params.get("from") ?? "";
	const toDay = params.get("to") ?? "";

	const window = useMemo(() => {
		const today = startOfDay(new Date());
		if (range in RANGES) {
			return lastDays(RANGES[range as keyof typeof RANGES]);
		}
		if (range === "custom" && fromDay) {
			return {
				start: parseDay(fromDay),
				end: toDay ? parseDay(toDay) : today,
			};
		}
		return { start: undefined, end: today };
	}, [range, fromDay, toDay]);

	const query = {
		...(window.start && { from: window.start.toISOString() }),
		...(range === "custom" &&
			toDay && { to: addDays(parseDay(toDay), 1).toISOString() }),
		...(category && { category }),
		...(userId && { userId }),
	};

	const update = (next: Record<string, string | undefined>) => {
		const p = new URLSearchParams(params);
		for (const [k, v] of Object.entries(next)) {
			if (v) p.set(k, v);
			else p.delete(k);
		}
		setParams(p, { replace: true });
	};

	return { range, category, userId, fromDay, toDay, window, query, update };
}

import { type FormEvent, useMemo } from "react";
import { useSearchParams } from "react-router";
import { formValues } from "./components.tsx";

export const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

const RANGES = { "7d": 7, "30d": 30, "90d": 90 } as const;
type Range = keyof typeof RANGES | "all" | "custom";

/** Local YYYY-MM-DD. */
export const dayKey = (d: Date) =>
	`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const startOfDay = (d: Date) =>
	new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) =>
	new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const parseDay = (s: string) => {
	const [y, m, d] = s.split("-").map(Number);
	return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
};

/**
 * Filters live in the URL (?range=30d&category=comment&userId=u1), so links and
 * reloads keep them. Returns the API query plus the day window for charts.
 */
export function useFilters() {
	const [params, setParams] = useSearchParams();
	const range = (params.get("range") ?? "30d") as Range;
	const category = params.get("category") ?? "";
	const userId = params.get("userId") ?? "";
	const fromDay = params.get("from") ?? "";
	const toDay = params.get("to") ?? "";

	const window = useMemo(() => {
		const today = startOfDay(new Date());
		if (range in RANGES)
			return {
				start: addDays(today, 1 - RANGES[range as keyof typeof RANGES]),
				end: today,
			};
		if (range === "custom" && fromDay)
			return { start: parseDay(fromDay), end: toDay ? parseDay(toDay) : today };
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

export function FilterBar({
	categories = [],
	showUser = false,
}: {
	categories?: string[];
	showUser?: boolean;
}) {
	const f = useFilters();

	function onSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const v = formValues(e.currentTarget);
		f.update({
			category: v.category?.trim(),
			userId: v.userId?.trim(),
			from: v.from,
			to: v.to,
		});
	}

	return (
		<form
			className="filters"
			onSubmit={onSubmit}
			key={`${f.category}|${f.userId}|${f.fromDay}|${f.toDay}`}
		>
			<fieldset className="segmented" aria-label="Date range">
				{(["7d", "30d", "90d", "all", "custom"] as const).map((r) => (
					<button
						key={r}
						type="button"
						className={f.range === r ? "on" : ""}
						onClick={() =>
							f.update({
								range: r,
								...(r !== "custom" && { from: undefined, to: undefined }),
							})
						}
					>
						{r === "all" ? "All time" : r === "custom" ? "Custom" : `Last ${r}`}
					</button>
				))}
			</fieldset>
			{f.range === "custom" && (
				<>
					<input
						type="date"
						name="from"
						defaultValue={f.fromDay}
						aria-label="From"
					/>
					<span className="muted">to</span>
					<input type="date" name="to" defaultValue={f.toDay} aria-label="To" />
				</>
			)}
			<input
				name="category"
				list="categories"
				placeholder="All categories"
				defaultValue={f.category}
				aria-label="Category"
			/>
			<datalist id="categories">
				{categories.map((c) => (
					<option key={c} value={c} />
				))}
			</datalist>
			{showUser && (
				<input
					name="userId"
					placeholder="User id"
					defaultValue={f.userId}
					aria-label="User id"
				/>
			)}
			<button type="submit" className="secondary">
				Apply
			</button>
			{(f.category || f.userId) && (
				<button
					type="button"
					className="ghost"
					onClick={() => f.update({ category: undefined, userId: undefined })}
				>
					Clear
				</button>
			)}
		</form>
	);
}

/** Every local day in [start, end], for filling gaps in daily series. */
export function daysBetween(start: Date, end: Date) {
	const out: string[] = [];
	for (let d = startOfDay(start); d <= end; d = addDays(d, 1))
		out.push(dayKey(d));
	return out;
}
export { parseDay };

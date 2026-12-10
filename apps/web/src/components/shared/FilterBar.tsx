import type { FormEvent } from "react";
import { useFilters } from "../../hooks/useFilters.ts";
import { readFormValues } from "../../lib/form.ts";

interface FilterBarProps {
	categories?: string[];
	showUser?: boolean;
}

const RANGE_OPTIONS = ["7d", "30d", "90d", "all", "custom"] as const;

export function FilterBar({
	categories = [],
	showUser = false,
}: FilterBarProps) {
	const f = useFilters();

	function handleSubmit(e: FormEvent<HTMLFormElement>) {
		e.preventDefault();
		const v = readFormValues(e.currentTarget);
		f.update({
			category: v.category?.trim(),
			userId: v.userId?.trim(),
			from: v.from,
			to: v.to,
		});
	}

	return (
		<form
			className="tp-filter-bar"
			onSubmit={handleSubmit}
			key={`${f.category}|${f.userId}|${f.fromDay}|${f.toDay}`}
		>
			<fieldset className="tp-segmented" aria-label="Date range">
				{RANGE_OPTIONS.map((r) => (
					<button
						key={r}
						type="button"
						className={f.range === r ? "is-active" : ""}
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
						className="tp-input tp-filter-input"
						defaultValue={f.fromDay}
						aria-label="From date"
					/>
					<span className="muted small">to</span>
					<input
						type="date"
						name="to"
						className="tp-input tp-filter-input"
						defaultValue={f.toDay}
						aria-label="To date"
					/>
				</>
			)}

			<input
				name="category"
				list="tp-categories"
				className="tp-input tp-filter-input"
				placeholder="All categories"
				defaultValue={f.category}
				aria-label="Category"
			/>
			<datalist id="tp-categories">
				{categories.map((c) => (
					<option key={c} value={c} />
				))}
			</datalist>

			{showUser && (
				<input
					name="userId"
					className="tp-input tp-filter-input"
					placeholder="Filter by user ID"
					defaultValue={f.userId}
					aria-label="User ID"
				/>
			)}

			<button type="submit" className="tp-btn tp-btn-secondary tp-btn-sm">
				Apply
			</button>

			{(f.category || f.userId) && (
				<button
					type="button"
					className="tp-btn tp-btn-ghost tp-btn-sm"
					onClick={() => f.update({ category: undefined, userId: undefined })}
				>
					Clear
				</button>
			)}
		</form>
	);
}

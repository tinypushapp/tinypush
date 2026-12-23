import { Link } from "react-router";
import {
	EmptyState,
	ErrorBanner,
	FilterBar,
	SkeletonCard,
	SkeletonTable,
	SkeletonTiles,
	StatTile,
} from "../../../components/shared/index.ts";
import { timeZone, useFilters } from "../../../hooks/useFilters.ts";
import { useProjectId } from "../../projects/index.ts";
import { StatusDot } from "../../system/index.ts";
import {
	useProjectPresence,
	useProjectStats,
} from "../hooks/useProjectStats.ts";
import { DailyChart } from "./DailyChart.tsx";
import "../stats.css";

const pct = (part: number, whole: number) =>
	whole ? `${Math.round((part / whole) * 100)}%` : "—";

export function OverviewPage() {
	const projectId = useProjectId();
	const f = useFilters();
	const query = { ...f.query, tz: timeZone };

	const stats = useProjectStats(projectId, query);
	const { category: _, ...withoutCategory } = query;
	const allCategories = useProjectStats(projectId, withoutCategory);
	const presence = useProjectPresence(projectId);

	const categoryNames = (allCategories.data?.categories ?? []).flatMap((c) =>
		c.category ? [c.category] : [],
	);

	const t = stats.data?.totals;
	const connections = presence.data?.connections;
	const tiles = t
		? [
				{ label: "Sent", value: t.sent, note: "In this range" },
				{
					label: "Viewed",
					value: t.seen,
					note: `${pct(t.seen, t.sent)} of sent`,
				},
				{
					label: "Read",
					value: t.read,
					note: `${pct(t.read, t.sent)} of sent`,
				},
				{
					label: "Archived",
					value: t.archived,
					note: `${pct(t.archived, t.sent)} of sent`,
				},
			]
		: [];

	const notificationsLink = (category: string | null) => {
		const p = new URLSearchParams(window.location.search);
		if (category) p.set("category", category);
		return `../notifications?${p}`;
	};

	return (
		<div className="tp-page">
			<FilterBar categories={categoryNames} />

			<ErrorBanner error={stats.error} onRetry={() => void stats.refetch()} />

			{stats.isLoading && (
				<>
					<SkeletonTiles count={5} />
					<SkeletonCard blockHeight={248} />
					<SkeletonTable rows={4} />
				</>
			)}

			{tiles.length > 0 && (
				<div className="tp-stats-tiles">
					<StatTile
						label="Online now"
						marker={<StatusDot status={presence.data ? "ok" : "unknown"} />}
						value={presence.data?.users ?? "—"}
						note={
							connections === undefined
								? "Checking…"
								: `${connections} open connection${connections === 1 ? "" : "s"}`
						}
						to="../users"
					/>
					{tiles.map((tile) => (
						<StatTile key={tile.label} {...tile} />
					))}
				</div>
			)}

			{stats.data && t?.sent === 0 && (
				<EmptyState
					title="No notifications in this range"
					description="Try a longer range, or send one from the console or with an API key."
					action={
						<Link
							to="../notifications?compose=1"
							className="tp-btn tp-btn-accent tp-btn-sm"
						>
							Send notification
						</Link>
					}
				/>
			)}

			{stats.data && !!t?.sent && (
				<>
					<DailyChart
						daily={stats.data.daily}
						start={f.window.start}
						end={f.window.end}
					/>

					<section className="tp-card is-flush">
						<div className="tp-card-head">
							<h2 className="tp-card-title">By category</h2>
						</div>
						<div className="tp-table-wrap">
							<table className="tp-table">
								<thead>
									<tr>
										<th>Category</th>
										<th className="is-num">Sent</th>
										<th className="is-num">Viewed</th>
										<th className="is-num">Read</th>
										<th className="is-num">Read rate</th>
									</tr>
								</thead>
								<tbody>
									{stats.data.categories.map((c) => (
										<tr key={c.category ?? "__none"}>
											<td>
												<div className="tp-cat-cell">
													<Link
														to={notificationsLink(c.category)}
														className="tp-row-link"
													>
														{c.category ?? "No category"}
													</Link>
													<span
														className="tp-cat-share"
														style={{ width: `${(c.sent / t.sent) * 100}%` }}
														aria-hidden="true"
													/>
												</div>
											</td>
											<td className="is-num">{c.sent.toLocaleString()}</td>
											<td className="is-num">{c.seen.toLocaleString()}</td>
											<td className="is-num">{c.read.toLocaleString()}</td>
											<td className="is-num">{pct(c.read, c.sent)}</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					</section>
				</>
			)}

			<p className="muted small" style={{ margin: 0 }}>
				Viewed and read counts come from your users’ inboxes, as they open them.
			</p>
		</div>
	);
}

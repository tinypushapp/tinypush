import { Link } from "react-router";
import {
	EmptyState,
	ErrorBanner,
	FilterBar,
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
	const tiles = t
		? [
				{
					label: "Online now",
					value: presence.data?.users ?? 0,
					note: presence.data
						? `${presence.data.connections} open connection(s)`
						: "Checking...",
					isLive: true,
				},
				{ label: "Sent", value: t.sent, note: "Notifications created" },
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

			{stats.isLoading ? (
				<div className="tp-stats-tiles" aria-busy="true">
					{[1, 2, 3, 4, 5].map((i) => (
						<div key={i} className="tp-stat-tile">
							<div className="tp-skel" style={{ height: 12, width: "50%" }} />
							<div className="tp-skel" style={{ height: 28, width: "40%" }} />
							<div className="tp-skel" style={{ height: 12, width: "70%" }} />
						</div>
					))}
				</div>
			) : (
				tiles.length > 0 && (
					<div className="tp-stats-tiles">
						{tiles.map((tile) => (
							<article
								key={tile.label}
								className={`tp-stat-tile ${tile.isLive ? "is-live" : ""}`}
							>
								<span className="tp-stat-label">
									{tile.isLive && <StatusDot status="ok" />}
									{tile.label}
								</span>
								<span className="tp-stat-value">
									{tile.value.toLocaleString()}
								</span>
								<span className="tp-stat-note">{tile.note}</span>
							</article>
						))}
					</div>
				)
			)}

			{stats.data && t?.sent === 0 && (
				<EmptyState
					title="No notifications in this range"
					description="Send a test notification from the Notifications tab or post to /v1/notifications using an API key."
					action={
						<Link
							to={`../notifications`}
							className="tp-btn tp-btn-accent tp-btn-sm"
						>
							Send test notification →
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

					<section>
						<h2 className="tp-section-label">Delivery by category</h2>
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
												<Link
													to={notificationsLink(c.category)}
													className="tp-cat-link"
												>
													{c.category ?? (
														<span className="muted">(uncategorized)</span>
													)}
												</Link>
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
				Viewed and read metrics update automatically when end users open or
				acknowledge notifications via the Inbox API.
			</p>
		</div>
	);
}

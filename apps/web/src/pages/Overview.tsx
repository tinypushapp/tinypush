import { useQuery } from "@tanstack/react-query";
import { getProjectStats } from "@tinypush/sdk";
import { Link } from "react-router";
import { unwrap } from "../api.ts";
import { Empty, ErrorText } from "../components.tsx";
import { FilterBar, timeZone, useFilters } from "../filters.tsx";
import { DailyChart } from "../ui/DailyChart.tsx";
import { usePresence } from "../usePresence.ts";
import { useProjectId } from "./ProjectLayout.tsx";

const pct = (part: number, whole: number) =>
	whole ? `${Math.round((part / whole) * 100)}%` : "—";

export function Overview() {
	const projectId = useProjectId();
	const f = useFilters();
	const query = { ...f.query, tz: timeZone };
	const stats = useQuery({
		queryKey: ["stats", projectId, query],
		queryFn: () => unwrap(getProjectStats({ path: { projectId }, query })),
		placeholderData: (prev) => prev,
	});
	// Category suggestions ignore the category filter itself.
	const { category: _, ...withoutCategory } = query;
	const allCategories = useQuery({
		queryKey: ["stats", projectId, withoutCategory],
		queryFn: () =>
			unwrap(getProjectStats({ path: { projectId }, query: withoutCategory })),
	});
	const categoryNames = (allCategories.data?.categories ?? []).flatMap((c) =>
		c.category ? [c.category] : [],
	);

	const t = stats.data?.totals;
	const presence = usePresence(projectId);
	const tiles = t && [
		{
			label: "Online now",
			value: presence.data?.users ?? 0,
			note: presence.data
				? `${presence.data.connections} open connection(s)`
				: "…",
			live: true,
		},
		{ label: "Sent", value: t.sent, note: "notifications created" },
		{ label: "Viewed", value: t.seen, note: `${pct(t.seen, t.sent)} of sent` },
		{ label: "Read", value: t.read, note: `${pct(t.read, t.sent)} of sent` },
		{
			label: "Archived",
			value: t.archived,
			note: `${pct(t.archived, t.sent)} of sent`,
		},
	];
	const notificationsLink = (category: string | null) => {
		const p = new URLSearchParams(window.location.search);
		if (category) p.set("category", category);
		return `../notifications?${p}`;
	};

	return (
		<>
			<FilterBar categories={categoryNames} />
			<ErrorText error={stats.error} />
			{tiles && (
				<div className="tiles">
					{tiles.map((tile) => (
						<div key={tile.label} className="tile">
							<span className="tile-label">
								{"live" in tile && (
									<span className="live-dot" aria-hidden="true" />
								)}{" "}
								{tile.label}
							</span>
							<span className="tile-value">{tile.value.toLocaleString()}</span>
							<span className="tile-note">{tile.note}</span>
						</div>
					))}
				</div>
			)}
			{stats.data && t?.sent === 0 && (
				<Empty>No notifications in this range.</Empty>
			)}
			{stats.data && !!t?.sent && (
				<>
					<DailyChart
						daily={stats.data.daily}
						start={f.window.start}
						end={f.window.end}
					/>
					<section>
						<h3>By category</h3>
						<table>
							<thead>
								<tr>
									<th>Category</th>
									<th className="num">Sent</th>
									<th className="num">Viewed</th>
									<th className="num">Read</th>
									<th className="num">Read rate</th>
								</tr>
							</thead>
							<tbody>
								{stats.data.categories.map((c) => (
									<tr key={c.category ?? "__none"}>
										<td>
											<Link to={notificationsLink(c.category)}>
												{c.category ?? <span className="muted">(none)</span>}
											</Link>
										</td>
										<td className="num">{c.sent.toLocaleString()}</td>
										<td className="num">{c.seen.toLocaleString()}</td>
										<td className="num">{c.read.toLocaleString()}</td>
										<td className="num">{pct(c.read, c.sent)}</td>
									</tr>
								))}
							</tbody>
						</table>
					</section>
				</>
			)}
			<p className="muted small">
				Viewed and read are set by your users' inboxes, so they stay at 0 until
				the end-user inbox API is live. Days are in {timeZone}.
			</p>
		</>
	);
}

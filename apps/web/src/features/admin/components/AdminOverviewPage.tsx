import { Link } from "react-router";
import {
	ErrorBanner,
	SkeletonCard,
	SkeletonTiles,
	StatTile,
} from "../../../components/shared/index.ts";
import { useAdminOverview } from "../hooks/useAdmin.ts";
import { ActivityChart } from "./ActivityChart.tsx";

const n = (v: number) => v.toLocaleString();

export function AdminOverviewPage() {
	const overview = useAdminOverview();
	const d = overview.data;

	if (overview.isLoading)
		return (
			<>
				<SkeletonTiles count={6} />
				<SkeletonCard blockHeight={220} />
			</>
		);

	if (!d)
		return (
			<ErrorBanner
				error={overview.error}
				onRetry={() => void overview.refetch()}
			/>
		);

	const tiles = [
		{
			label: "Organizations",
			value: d.totals.organizations,
			note: `+${n(d.last24h.signups)} sign-ups in 24h`,
			to: "/admin/organizations",
		},
		{
			label: "Users",
			value: d.totals.users,
			note: "Dashboard accounts",
			to: "/admin/users",
		},
		{
			label: "Projects",
			value: d.totals.projects,
			note: `+${n(d.last24h.projects)} in 24h`,
			to: "/admin/projects",
		},
		{
			label: "Notifications",
			value: d.totals.notifications,
			note: `${n(d.last24h.notifications)} in 24h`,
		},
		{
			label: "Active API keys",
			value: d.totals.activeApiKeys,
			note: "Not revoked",
		},
		{
			label: "Online end users",
			value: d.totals.onlineUsers,
			note: "Connected right now",
			marker: <span className="tp-live-dot" />,
		},
	];

	return (
		<>
			<ErrorBanner error={overview.error} />
			<div className="tp-stats-tiles">
				{tiles.map((t) => (
					<StatTile key={t.label} {...t} />
				))}
			</div>

			<div className="tp-admin-grid">
				<ActivityChart daily={d.daily} />
				<section className="tp-card">
					<div className="tp-card-head">
						<div>
							<h2 className="tp-card-title">Busiest projects</h2>
							<p className="tp-card-desc">By notifications in the last 24h</p>
						</div>
					</div>
					{d.topProjects.length === 0 ? (
						<p className="muted small">No notifications in the last 24h.</p>
					) : (
						<ol className="tp-admin-top">
							{d.topProjects.map((p) => (
								<li key={p.id}>
									<div>
										<strong>{p.name}</strong>
										<span className="muted small">{p.organizationName}</span>
									</div>
									<span className="tp-mono">{n(p.sent)}</span>
								</li>
							))}
						</ol>
					)}
					<div className="tp-admin-links">
						<Link to="/system">System health</Link>
						<Link to="/admin/logs">Logs</Link>
					</div>
				</section>
			</div>
			<p className="muted small">
				Updated {new Date(d.generatedAt).toLocaleTimeString()} · cached up to
				15s
			</p>
		</>
	);
}

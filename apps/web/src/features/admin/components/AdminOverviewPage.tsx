import { Link } from "react-router";
import { ErrorBanner } from "../../../components/shared/index.ts";
import { useAdminOverview } from "../hooks/useAdmin.ts";
import { ActivityChart } from "./ActivityChart.tsx";
// Stat tile styles are shared with the project overview.
import "../../stats/stats.css";

const n = (v: number) => v.toLocaleString();

export function AdminOverviewPage() {
	const overview = useAdminOverview();
	const d = overview.data;

	if (overview.isLoading)
		return (
			<div className="tp-stats-tiles" aria-busy="true">
				{[1, 2, 3, 4, 5, 6].map((i) => (
					<div key={i} className="tp-stat-tile">
						<div className="tp-skel" style={{ height: 14, width: "50%" }} />
						<div
							className="tp-skel"
							style={{ height: 28, width: "70%", marginTop: 10 }}
						/>
					</div>
				))}
			</div>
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
			note: `+${n(d.last24h.signups)} signups today`,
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
			note: "Open SSE streams",
			isLive: true,
		},
	];

	return (
		<>
			<ErrorBanner error={overview.error} />
			<div className="tp-stats-tiles tp-admin-tiles">
				{tiles.map((t) => {
					const body = (
						<>
							<span className="tp-stat-label">
								{t.isLive && <span className="tp-live-dot" />}
								{t.label}
							</span>
							<span className="tp-stat-value">{n(t.value)}</span>
							<span className="tp-stat-note">{t.note}</span>
						</>
					);
					return t.to ? (
						<Link key={t.label} to={t.to} className="tp-stat-tile is-link">
							{body}
						</Link>
					) : (
						<div key={t.label} className="tp-stat-tile">
							{body}
						</div>
					);
				})}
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
						<Link to="/system">System health →</Link>
						<Link to="/admin/logs">Logs →</Link>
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

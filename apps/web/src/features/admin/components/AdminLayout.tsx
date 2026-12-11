import { Navigate, NavLink, Outlet } from "react-router";
import { ErrorBanner } from "../../../components/shared/index.ts";
import { useCurrentUser } from "../hooks/useCurrentUser.ts";
import "../admin.css";

const TABS = [
	{ to: "/admin", label: "Overview", end: true },
	{ to: "/admin/organizations", label: "Organizations" },
	{ to: "/admin/projects", label: "Projects" },
	{ to: "/admin/users", label: "Users" },
	{ to: "/admin/logs", label: "Logs" },
];

/** Super-admin area. Non-admins are sent home; the API enforces it too. */
export function AdminLayout() {
	const user = useCurrentUser();
	if (user.isLoading) {
		return (
			<div className="tp-page" aria-busy="true">
				<div className="tp-skel" style={{ height: 34, width: 240 }} />
				<div className="tp-skel" style={{ height: 180 }} />
			</div>
		);
	}
	if (user.error)
		return (
			<ErrorBanner error={user.error} onRetry={() => void user.refetch()} />
		);
	if (!user.data?.isSuperAdmin) return <Navigate to="/home" replace />;

	return (
		<div className="tp-page tp-admin">
			<header className="tp-page-head">
				<div>
					<span className="tp-eyebrow">Super admin</span>
					<h1>Platform console</h1>
					<p className="tp-page-sub">
						Every organization, project and process on this deployment.
					</p>
				</div>
				<div className="tp-page-actions">
					<span className="tp-pill is-dark">Admin</span>
				</div>
			</header>
			<nav className="tp-admin-tabs" aria-label="Admin sections">
				{TABS.map((t) => (
					<NavLink key={t.to} to={t.to} end={t.end}>
						{t.label}
					</NavLink>
				))}
			</nav>
			<Outlet />
		</div>
	);
}

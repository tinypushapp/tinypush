import { Navigate, NavLink, Outlet } from "react-router";
import {
	ErrorBanner,
	PageHeader,
	Skeleton,
	SkeletonTiles,
} from "../../../components/shared/index.ts";
import { useCurrentUser } from "../../../hooks/useCurrentUser.ts";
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
				<Skeleton width={220} height={28} />
				<SkeletonTiles count={6} />
			</div>
		);
	}
	if (user.error)
		return (
			<ErrorBanner error={user.error} onRetry={() => void user.refetch()} />
		);
	if (!user.data?.isSuperAdmin) return <Navigate to="/home" replace />;

	return (
		<div className="tp-page">
			<PageHeader
				title="Admin console"
				subtitle="Every organization, project and user on this deployment."
			/>
			<nav className="tp-tabs" aria-label="Admin sections">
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

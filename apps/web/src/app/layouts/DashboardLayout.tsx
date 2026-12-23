import { useQuery } from "@tanstack/react-query";
import { getOrganization, me } from "@tinypush/sdk";
import { useEffect, useState } from "react";
import {
	Navigate,
	Outlet,
	useLocation,
	useNavigate,
	useParams,
} from "react-router";
import { unwrap } from "../../api.ts";
import { useSetupProgress } from "../../features/home/index.ts";
import {
	CreateProjectDialog,
	useActiveProject,
} from "../../features/projects/index.ts";
import { useSystemHealth } from "../../features/system/index.ts";
import {
	useOrganizations,
	useSwitchOrganization,
} from "../../features/team/index.ts";
import { planName } from "../../lib/plan.ts";
import { session } from "../../session.ts";
import { PROJECT_NAV } from "./navigation.ts";
import { SidebarNav } from "./SidebarNav.tsx";
import { SuspendedNotice } from "./SuspendedNotice.tsx";
import { Topbar } from "./Topbar.tsx";
import { WorkerNoticeBanner } from "./WorkerNoticeBanner.tsx";
import "./dashboard-layout.css";

export function DashboardLayout() {
	const navigate = useNavigate();
	const location = useLocation();
	const { projectId } = useParams();
	const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
	const [isCollapsed, setIsCollapsed] = useState(session.isSidebarCollapsed);
	const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);

	// These all start at once; waiting for the user first would add a round trip.
	const hasSession = !!session.get();
	const user = useQuery({
		queryKey: ["me"],
		queryFn: () => unwrap(me()),
		enabled: hasSession,
	});
	const org = useQuery({
		queryKey: ["organization"],
		queryFn: () => unwrap(getOrganization()),
		enabled: hasSession,
	});
	const isSuspended = user.data?.organizationSuspended ?? false;
	const { list: projectList, activeProject } = useActiveProject({
		enabled: hasSession && !isSuspended,
	});
	const organizations = useOrganizations(hasSession);
	const switchOrg = useSwitchOrganization();
	const health = useSystemHealth();

	useEffect(() => {
		if (activeProject?.id) {
			session.setProjectId(activeProject.id);
		}
	}, [activeProject?.id]);

	const setup = useSetupProgress({ enabled: hasSession && !isSuspended });

	if (!hasSession) return <Navigate to="/login" replace />;
	if (user.data && !user.data.onboardingCompleted)
		return <Navigate to="/onboarding" replace />;
	if (isSuspended)
		return (
			<SuspendedNotice
				orgName={org.data?.name}
				reason={org.data?.suspendedReason}
				organizations={organizations.data?.data ?? []}
				onSwitch={(id) => switchOrg.mutate(id)}
				onLogout={() => {
					session.clear();
					navigate("/login");
				}}
			/>
		);

	const section = projectId
		? (location.pathname.split("/")[3] ?? "overview")
		: undefined;
	const systemStatus = health.error
		? "down"
		: (health.data?.status ?? "unknown");

	const statusLabel =
		systemStatus === "ok"
			? "All systems normal"
			: systemStatus === "warn"
				? "Needs attention"
				: systemStatus === "down"
					? "System degraded"
					: "Checking system";

	function handleToggleCollapse() {
		session.setSidebarCollapsed(!isCollapsed);
		setIsCollapsed(!isCollapsed);
	}

	return (
		<div className={`tp-dash-shell ${isCollapsed ? "is-collapsed" : ""}`}>
			{isMobileNavOpen && (
				<button
					type="button"
					className="tp-dash-backdrop"
					aria-label="Close navigation"
					onClick={() => setIsMobileNavOpen(false)}
				/>
			)}

			<SidebarNav
				isOpen={isMobileNavOpen}
				isCollapsed={isCollapsed}
				onToggleCollapse={handleToggleCollapse}
				onCloseMobile={() => setIsMobileNavOpen(false)}
				activeProjectId={activeProject?.id}
				activeProjectName={activeProject?.name}
				systemStatus={systemStatus}
				statusLabel={statusLabel}
				setup={location.pathname === "/home" ? undefined : setup}
				isSuperAdmin={user.data?.isSuperAdmin ?? false}
			/>

			<div className="tp-dash-main">
				<Topbar
					orgName={org.data?.name}
					plan={org.data && planName(org.data.usage)}
					organizations={organizations.data?.data ?? []}
					activeOrganizationId={user.data?.organizationId}
					onSwitchOrganization={(id) => switchOrg.mutate(id)}
					userEmail={user.data?.email}
					projects={projectList}
					activeProject={activeProject}
					section={PROJECT_NAV.find((item) => item.to === section)?.label}
					onOpenMobileNav={() => setIsMobileNavOpen(true)}
					onSelectProject={(id) => {
						session.setProjectId(id);
						navigate(`/projects/${id}/${section ?? "overview"}`);
					}}
					onOpenCreateProject={() => setIsCreateProjectOpen(true)}
					isSuperAdmin={user.data?.isSuperAdmin ?? false}
					onLogout={() => {
						session.clear();
						navigate("/login");
					}}
				/>

				<main className="tp-dash-content">
					{health.data?.worker.status === "down" &&
						health.data.database.status !== "down" && <WorkerNoticeBanner />}
					<Outlet />
				</main>
			</div>

			<CreateProjectDialog
				open={isCreateProjectOpen}
				onClose={() => setIsCreateProjectOpen(false)}
			/>
		</div>
	);
}

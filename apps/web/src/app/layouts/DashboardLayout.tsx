import { useQuery } from "@tanstack/react-query";
import {
	getOrganization,
	getProjectStats,
	listApiKeys,
	listProjects,
	me,
} from "@tinypush/sdk";
import { useEffect, useState } from "react";
import {
	Navigate,
	Outlet,
	useLocation,
	useNavigate,
	useParams,
} from "react-router";
import { unwrap } from "../../api.ts";
import { CreateProjectDialog } from "../../features/projects/index.ts";
import { useSystemHealth } from "../../features/system/index.ts";
import {
	useOrganizations,
	useSwitchOrganization,
} from "../../features/team/index.ts";
import { DOCS_URL } from "../../lib/config.ts";
import { planName } from "../../lib/plan.ts";
import { session } from "../../session.ts";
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
	const [isCollapsed, setIsCollapsed] = useState(false);
	const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);

	const user = useQuery({
		queryKey: ["me"],
		queryFn: () => unwrap(me()),
		enabled: !!session.get(),
	});
	const org = useQuery({
		queryKey: ["organization"],
		queryFn: () => unwrap(getOrganization()),
		enabled: user.isSuccess,
	});
	const isSuspended = user.data?.organizationSuspended ?? false;
	const projects = useQuery({
		queryKey: ["projects"],
		queryFn: () => unwrap(listProjects()),
		enabled: user.isSuccess && !isSuspended,
	});
	const organizations = useOrganizations(user.isSuccess);
	const switchOrg = useSwitchOrganization();
	const health = useSystemHealth();

	const projectList = projects.data?.data ?? [];
	const savedProjectId = session.getProjectId();
	const activeProject =
		(projectId && projectList.find((p) => p.id === projectId)) ||
		(savedProjectId && projectList.find((p) => p.id === savedProjectId)) ||
		projectList[0];

	useEffect(() => {
		if (activeProject?.id) {
			session.setProjectId(activeProject.id);
		}
	}, [activeProject?.id]);

	const activeProjectId = activeProject?.id;
	const projectKeys = useQuery({
		queryKey: ["apiKeys", activeProjectId],
		queryFn: () =>
			unwrap(listApiKeys({ path: { projectId: activeProjectId as string } })),
		enabled: !!activeProjectId && !isSuspended,
	});
	const projectStats = useQuery({
		queryKey: ["stats", activeProjectId, { tz: "UTC" }],
		queryFn: () =>
			unwrap(
				getProjectStats({
					path: { projectId: activeProjectId as string },
					query: { tz: "UTC" },
				}),
			),
		enabled: !!activeProjectId,
	});

	if (!session.get()) return <Navigate to="/login" replace />;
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

	const systemStatus = health.error
		? "down"
		: (health.data?.status ?? "unknown");

	const statusLabel =
		systemStatus === "ok"
			? "All systems operational"
			: systemStatus === "warn"
				? "System needs attention"
				: systemStatus === "down"
					? "System degraded"
					: "Checking system";

	const hasProject = projectList.length > 0;
	const hasActiveKey = (projectKeys.data?.data ?? []).some((k) => !k.revokedAt);
	const hasSentNotification = (projectStats.data?.totals.sent ?? 0) > 0;
	const isWorkerRunning = health.data?.worker.status === "ok";

	const setupDoneCount =
		(hasProject ? 1 : 0) +
		(hasActiveKey ? 1 : 0) +
		(hasSentNotification ? 1 : 0) +
		(isWorkerRunning ? 1 : 0);

	const setupTarget = !hasProject
		? "/projects"
		: !hasActiveKey
			? `/projects/${activeProjectId}/api-keys`
			: !hasSentNotification
				? `/projects/${activeProjectId}/notifications`
				: "/system";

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
				onToggleCollapse={() => setIsCollapsed((prev) => !prev)}
				onCloseMobile={() => setIsMobileNavOpen(false)}
				activeProjectId={activeProject?.id}
				activeProjectName={activeProject?.name}
				docsUrl={DOCS_URL}
				systemStatus={systemStatus}
				statusLabel={statusLabel}
				setupDoneCount={setupDoneCount}
				setupTarget={setupTarget}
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
					onOpenMobileNav={() => setIsMobileNavOpen(true)}
					onSelectProject={(id) => {
						session.setProjectId(id);
						const subtab = projectId
							? (location.pathname.split("/")[3] ?? "overview")
							: "overview";
						navigate(`/projects/${id}/${subtab}`);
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

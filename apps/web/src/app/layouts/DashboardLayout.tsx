import { useQuery } from "@tanstack/react-query";
import { getOrganization, listProjects, me } from "@tinypush/sdk";
import { useState } from "react";
import {
	Link,
	Navigate,
	NavLink,
	Outlet,
	useNavigate,
	useParams,
} from "react-router";
import { unwrap } from "../../api.ts";
import { StatusDot, useSystemHealth } from "../../features/system/index.ts";
import { session } from "../../session.ts";
import "./dashboard-layout.css";

const docsUrl = `${import.meta.env.VITE_API_URL ?? "http://localhost:3000"}/docs`;

export function DashboardLayout() {
	const navigate = useNavigate();
	const { projectId } = useParams();
	const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
	const [isCollapsed, setIsCollapsed] = useState(false);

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
	const projects = useQuery({
		queryKey: ["projects"],
		queryFn: () => unwrap(listProjects()),
		enabled: user.isSuccess,
	});
	const health = useSystemHealth();

	if (!session.get()) return <Navigate to="/login" replace />;

	const projectList = projects.data?.data ?? [];
	const activeProject = projectId
		? projectList.find((p) => p.id === projectId)
		: undefined;
	const systemStatus = health.error
		? "down"
		: (health.data?.status ?? "unknown");

	const setupDoneCount =
		(org.isSuccess ? 1 : 0) +
		(projectList.length > 0 ? 1 : 0) +
		(health.data?.worker.status === "ok" ? 1 : 0);

	const userInitial = (user.data?.email?.[0] ?? "U").toUpperCase();
	const closeNav = () => setIsMobileNavOpen(false);

	return (
		<div className={`tp-dash-shell ${isCollapsed ? "is-collapsed" : ""}`}>
			{isMobileNavOpen && (
				<button
					type="button"
					className="tp-dash-backdrop"
					aria-label="Close navigation"
					onClick={closeNav}
				/>
			)}

			<aside
				className={`tp-sidebar ${isMobileNavOpen ? "is-open" : ""} ${isCollapsed ? "is-collapsed" : ""}`}
				aria-label="Sidebar navigation"
			>
				<div className="tp-sidebar-top">
					{isCollapsed ? (
						<button
							type="button"
							className="tp-collapsed-brand-btn"
							aria-label="Expand sidebar"
							title="Expand sidebar"
							onClick={() => setIsCollapsed(false)}
						>
							<img
								src="/brand/icon.png"
								alt="tinypush"
								className="tp-collapsed-logo"
							/>
							<svg
								className="tp-collapsed-expand"
								width="16"
								height="16"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								strokeWidth="1.8"
								strokeLinecap="round"
								strokeLinejoin="round"
								aria-hidden="true"
							>
								<rect x="3" y="3" width="18" height="18" rx="2" />
								<line x1="9" y1="3" x2="9" y2="21" />
								<polyline points="14 9 17 12 14 15" />
							</svg>
						</button>
					) : (
						<>
							<Link to="/home" className="tp-sidebar-brand" onClick={closeNav}>
								<img
									src="/brand/wordmark-light.svg"
									alt="tinypush"
									height="20"
								/>
							</Link>
							<button
								type="button"
								className="tp-collapse-btn"
								aria-label="Collapse sidebar"
								title="Collapse sidebar"
								onClick={() => setIsCollapsed(true)}
							>
								<svg
									width="15"
									height="15"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									strokeWidth="1.8"
									strokeLinecap="round"
									strokeLinejoin="round"
									aria-hidden="true"
								>
									<rect x="3" y="3" width="18" height="18" rx="2" />
									<line x1="9" y1="3" x2="9" y2="21" />
								</svg>
							</button>
						</>
					)}
				</div>

				<div className="tp-sidebar-scroll">
					<div className="tp-nav-group">
						{!isCollapsed && <span className="tp-nav-label">Workspace</span>}
						<NavLink to="/home" className="tp-side-link" onClick={closeNav}>
							<svg
								width="16"
								height="16"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								strokeWidth="1.8"
								strokeLinecap="round"
								strokeLinejoin="round"
								aria-hidden="true"
							>
								<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
								<polyline points="9 22 9 12 15 12 15 22" />
							</svg>
							<span>Home</span>
						</NavLink>
						<NavLink
							to="/projects"
							end={!projectId}
							className="tp-side-link"
							onClick={closeNav}
						>
							<svg
								width="16"
								height="16"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								strokeWidth="1.8"
								strokeLinecap="round"
								strokeLinejoin="round"
								aria-hidden="true"
							>
								<rect x="3" y="3" width="7" height="7" rx="1.5" />
								<rect x="14" y="3" width="7" height="7" rx="1.5" />
								<rect x="3" y="14" width="7" height="7" rx="1.5" />
								<rect x="14" y="14" width="7" height="7" rx="1.5" />
							</svg>
							<span>Projects</span>
						</NavLink>
						<NavLink to="/settings" className="tp-side-link" onClick={closeNav}>
							<svg
								width="16"
								height="16"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								strokeWidth="1.8"
								strokeLinecap="round"
								strokeLinejoin="round"
								aria-hidden="true"
							>
								<circle cx="12" cy="12" r="3" />
								<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
							</svg>
							<span>Org Settings</span>
						</NavLink>
					</div>

					{projectId && (
						<div className="tp-nav-group">
							{!isCollapsed && (
								<span className="tp-nav-label">
									{activeProject?.name ?? "Project"}
								</span>
							)}
							<NavLink
								to={`/projects/${projectId}/overview`}
								className="tp-side-link"
								onClick={closeNav}
							>
								<svg
									width="16"
									height="16"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									strokeWidth="1.8"
									strokeLinecap="round"
									strokeLinejoin="round"
									aria-hidden="true"
								>
									<line x1="18" y1="20" x2="18" y2="10" />
									<line x1="12" y1="20" x2="12" y2="4" />
									<line x1="6" y1="20" x2="6" y2="14" />
								</svg>
								<span>Overview</span>
							</NavLink>
							<NavLink
								to={`/projects/${projectId}/notifications`}
								className="tp-side-link"
								onClick={closeNav}
							>
								<svg
									width="16"
									height="16"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									strokeWidth="1.8"
									strokeLinecap="round"
									strokeLinejoin="round"
									aria-hidden="true"
								>
									<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
									<path d="M13.73 21a2 2 0 0 1-3.46 0" />
								</svg>
								<span>Notifications</span>
							</NavLink>
							<NavLink
								to={`/projects/${projectId}/users`}
								className="tp-side-link"
								onClick={closeNav}
							>
								<svg
									width="16"
									height="16"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									strokeWidth="1.8"
									strokeLinecap="round"
									strokeLinejoin="round"
									aria-hidden="true"
								>
									<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
									<circle cx="9" cy="7" r="4" />
									<path d="M23 21v-2a4 4 0 0 0-3-3.87" />
									<path d="M16 3.13a4 4 0 0 1 0 7.75" />
								</svg>
								<span>Users</span>
							</NavLink>
							<NavLink
								to={`/projects/${projectId}/api-keys`}
								className="tp-side-link"
								onClick={closeNav}
							>
								<svg
									width="16"
									height="16"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									strokeWidth="1.8"
									strokeLinecap="round"
									strokeLinejoin="round"
									aria-hidden="true"
								>
									<path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
								</svg>
								<span>API Keys</span>
							</NavLink>
							<NavLink
								to={`/projects/${projectId}/settings`}
								className="tp-side-link"
								onClick={closeNav}
							>
								<svg
									width="16"
									height="16"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									strokeWidth="1.8"
									strokeLinecap="round"
									strokeLinejoin="round"
									aria-hidden="true"
								>
									<path d="M12 20h9" />
									<path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
								</svg>
								<span>Project Settings</span>
							</NavLink>
						</div>
					)}

					<div className="tp-nav-group">
						{!isCollapsed && <span className="tp-nav-label">Developers</span>}
						<a
							href={docsUrl}
							target="_blank"
							rel="noopener noreferrer"
							className="tp-side-link"
						>
							<svg
								width="16"
								height="16"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								strokeWidth="1.8"
								strokeLinecap="round"
								strokeLinejoin="round"
								aria-hidden="true"
							>
								<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
								<polyline points="14 2 14 8 20 8" />
								<line x1="16" y1="13" x2="8" y2="13" />
								<line x1="16" y1="17" x2="8" y2="17" />
							</svg>
							<span>API Docs</span>
						</a>
					</div>
				</div>

				<div className="tp-sidebar-footer">
					{!isCollapsed && (
						<Link to="/system" className="tp-setup-widget" onClick={closeNav}>
							<div className="tp-setup-top">
								<span>Setup progress</span>
								<span className="tp-setup-count">{setupDoneCount}/3</span>
							</div>
							<div className="tp-setup-bar">
								<span
									style={{
										width: `${Math.round((setupDoneCount / 3) * 100)}%`,
									}}
								/>
							</div>
						</Link>
					)}

					<div className="tp-user-row">
						<span className="tp-user-avatar" aria-hidden="true">
							{userInitial}
						</span>
						{!isCollapsed && (
							<div className="tp-user-info">
								<span className="tp-user-org">
									{org.data?.name ?? "Workspace"}
								</span>
								<span className="tp-user-email" title={user.data?.email ?? ""}>
									{user.data?.email ?? "Loading..."}
								</span>
							</div>
						)}
						<button
							type="button"
							className="tp-logout-icon"
							aria-label="Log out"
							title="Log out"
							onClick={() => {
								session.clear();
								navigate("/login");
							}}
						>
							<svg
								width="15"
								height="15"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								strokeWidth="1.8"
								strokeLinecap="round"
								strokeLinejoin="round"
								aria-hidden="true"
							>
								<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
								<polyline points="16 17 21 12 16 7" />
								<line x1="21" y1="12" x2="9" y2="12" />
							</svg>
						</button>
					</div>
				</div>
			</aside>

			<div className="tp-dash-main">
				<header className="tp-dash-topbar">
					<div className="tp-topbar-left">
						<button
							type="button"
							className="tp-mobile-trigger"
							aria-label="Open navigation"
							onClick={() => setIsMobileNavOpen(true)}
						>
							<svg
								width="18"
								height="18"
								viewBox="0 0 18 18"
								fill="none"
								stroke="currentColor"
								strokeWidth="1.6"
								strokeLinecap="round"
								aria-hidden="true"
							>
								<line x1="2" y1="4.5" x2="16" y2="4.5" />
								<line x1="2" y1="9" x2="16" y2="9" />
								<line x1="2" y1="13.5" x2="16" y2="13.5" />
							</svg>
						</button>
						<div className="tp-breadcrumb">
							<span>{org.data?.name ?? "Workspace"}</span>
							{activeProject && (
								<>
									<span className="tp-bc-sep">/</span>
									<strong>{activeProject.name}</strong>
								</>
							)}
						</div>
					</div>

					<Link to="/system" className="tp-topbar-health">
						<StatusDot status={systemStatus} />
						<span>
							{systemStatus === "ok"
								? "All systems operational"
								: systemStatus === "warn"
									? "System needs attention"
									: systemStatus === "down"
										? "System degraded"
										: "Checking system"}
						</span>
					</Link>
				</header>

				<main className="tp-dash-content">
					{health.data?.worker.status === "down" &&
						health.data.database.status !== "down" && (
							<div className="notice">
								<p>
									<strong>The worker isn&apos;t running.</strong> Notifications
									are saved but not delivered live until it starts.{" "}
									<Link to="/system">See System</Link>
								</p>
							</div>
						)}
					<Outlet />
				</main>
			</div>
		</div>
	);
}

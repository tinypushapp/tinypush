import { useState } from "react";
import { Link, NavLink } from "react-router";
import { StatusDot } from "../../features/system/index.ts";
import type { HealthStatus } from "../../features/system/utils/formatters.ts";
import { session } from "../../session.ts";

interface SidebarNavProps {
	isOpen: boolean;
	isCollapsed: boolean;
	onToggleCollapse: () => void;
	onCloseMobile: () => void;
	activeProjectId: string | undefined;
	activeProjectName: string | undefined;
	docsUrl: string;
	systemStatus: HealthStatus;
	statusLabel: string;
	setupDoneCount: number;
	setupTarget: string;
	isSuperAdmin: boolean;
}

export function SidebarNav({
	isOpen,
	isCollapsed,
	onToggleCollapse,
	onCloseMobile,
	activeProjectId,
	activeProjectName,
	docsUrl,
	systemStatus,
	statusLabel,
	setupDoneCount,
	setupTarget,
	isSuperAdmin,
}: SidebarNavProps) {
	const [isSetupDismissed, setIsSetupDismissed] = useState(
		session.isSetupWidgetDismissed,
	);
	// Hidden once dismissed or once every step is done.
	const isSetupVisible =
		!isCollapsed && !isSetupDismissed && setupDoneCount < 4;

	return (
		<aside
			className={`tp-sidebar ${isOpen ? "is-open" : ""} ${isCollapsed ? "is-collapsed" : ""}`}
			aria-label="Sidebar navigation"
		>
			<div className="tp-sidebar-top">
				{isCollapsed ? (
					<button
						type="button"
						className="tp-collapsed-brand-btn"
						aria-label="Expand sidebar"
						title="Expand sidebar"
						onClick={onToggleCollapse}
					>
						<img
							src="/brand/app-icon.svg"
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
						<Link
							to="/home"
							className="tp-sidebar-brand"
							onClick={onCloseMobile}
						>
							<img
								src="/brand/wordmark-light.svg"
								alt="tinypush"
								height="20"
								className="tp-logo-light"
							/>
							<img
								src="/brand/wordmark-dark.svg"
								alt="tinypush"
								height="20"
								className="tp-logo-dark"
							/>
						</Link>
						<button
							type="button"
							className="tp-collapse-btn"
							aria-label="Collapse sidebar"
							title="Collapse sidebar"
							onClick={onToggleCollapse}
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
					<NavLink to="/home" className="tp-side-link" onClick={onCloseMobile}>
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
						end
						className="tp-side-link"
						onClick={onCloseMobile}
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
					<NavLink
						to="/settings"
						className="tp-side-link"
						onClick={onCloseMobile}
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
							<circle cx="12" cy="12" r="3" />
							<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
						</svg>
						<span>Org Settings</span>
					</NavLink>
				</div>

				{activeProjectId && (
					<div className="tp-nav-group">
						{!isCollapsed && (
							<span className="tp-nav-label">
								{activeProjectName ?? "Project"}
							</span>
						)}
						<NavLink
							to={`/projects/${activeProjectId}/overview`}
							className="tp-side-link"
							onClick={onCloseMobile}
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
							to={`/projects/${activeProjectId}/notifications`}
							className="tp-side-link"
							onClick={onCloseMobile}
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
							to={`/projects/${activeProjectId}/users`}
							className="tp-side-link"
							onClick={onCloseMobile}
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
							to={`/projects/${activeProjectId}/testbed`}
							className="tp-side-link"
							onClick={onCloseMobile}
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
								<polygon points="5 3 19 12 5 21 5 3" />
							</svg>
							<span>Live testbed</span>
						</NavLink>
						<NavLink
							to={`/projects/${activeProjectId}/api-keys`}
							className="tp-side-link"
							onClick={onCloseMobile}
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
							to={`/projects/${activeProjectId}/settings`}
							className="tp-side-link"
							onClick={onCloseMobile}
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

				{isSuperAdmin && (
					<div className="tp-nav-group">
						{!isCollapsed && <span className="tp-nav-label">Platform</span>}
						<NavLink
							to="/admin"
							end
							className="tp-side-link"
							onClick={onCloseMobile}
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
								<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
							</svg>
							<span>Admin console</span>
						</NavLink>
						<NavLink
							to="/admin/logs"
							className="tp-side-link"
							onClick={onCloseMobile}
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
								<polyline points="4 17 10 11 4 5" />
								<line x1="12" y1="19" x2="20" y2="19" />
							</svg>
							<span>Logs</span>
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
				<Link
					to="/system"
					className={`tp-sidebar-health ${isCollapsed ? "is-collapsed" : ""}`}
					title={statusLabel}
					onClick={onCloseMobile}
				>
					<StatusDot status={systemStatus} />
					{!isCollapsed && <span>{statusLabel}</span>}
				</Link>

				{isSetupVisible && (
					<div className="tp-setup-wrap">
						<Link
							to={setupTarget}
							className="tp-setup-widget"
							onClick={onCloseMobile}
						>
							<div className="tp-setup-top">
								<span>Setup progress</span>
								<span className="tp-setup-count">{setupDoneCount}/4</span>
							</div>
							<div className="tp-setup-bar">
								<span
									style={{
										width: `${Math.round((setupDoneCount / 4) * 100)}%`,
									}}
								/>
							</div>
						</Link>
						<button
							type="button"
							className="tp-setup-close"
							aria-label="Hide setup progress"
							title="Hide"
							onClick={() => {
								session.dismissSetupWidget();
								setIsSetupDismissed(true);
							}}
						>
							×
						</button>
					</div>
				)}
			</div>
		</aside>
	);
}

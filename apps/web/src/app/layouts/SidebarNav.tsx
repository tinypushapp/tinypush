import { useState } from "react";
import { Link, NavLink } from "react-router";
import { Icon, type IconName } from "../../components/shared/index.ts";
import type { SetupProgress } from "../../features/home/index.ts";
import { StatusDot } from "../../features/system/index.ts";
import type { HealthStatus } from "../../features/system/utils/formatters.ts";
import { session } from "../../session.ts";
import {
	DOC_LINKS,
	ORGANIZATION_NAV,
	PLATFORM_NAV,
	PROJECT_NAV,
	WORKSPACE_NAV,
} from "./navigation.ts";
import { SetupWidget } from "./SetupWidget.tsx";

interface SidebarNavProps {
	isOpen: boolean;
	isCollapsed: boolean;
	onToggleCollapse: () => void;
	onCloseMobile: () => void;
	activeProjectId: string | undefined;
	activeProjectName: string | undefined;
	systemStatus: HealthStatus;
	statusLabel: string;
	/** Undefined where the page itself shows the steps. */
	setup: SetupProgress | undefined;
	isSuperAdmin: boolean;
}

interface SideLinkProps {
	to: string;
	label: string;
	icon: IconName;
	end?: boolean;
	onClick: () => void;
}

function SideLink({ to, label, icon, end, onClick }: SideLinkProps) {
	return (
		<NavLink
			to={to}
			end={end}
			className="tp-side-link"
			title={label}
			onClick={onClick}
		>
			<Icon name={icon} />
			<span>{label}</span>
		</NavLink>
	);
}

export function SidebarNav({
	isOpen,
	isCollapsed,
	onToggleCollapse,
	onCloseMobile,
	activeProjectId,
	activeProjectName,
	systemStatus,
	statusLabel,
	setup,
	isSuperAdmin,
}: SidebarNavProps) {
	const [isSetupDismissed, setIsSetupDismissed] = useState(
		session.isSetupWidgetDismissed,
	);
	const isSetupVisible =
		!isCollapsed &&
		!isSetupDismissed &&
		setup?.isLoaded &&
		setup.doneCount < setup.steps.length;

	const groups = [
		{ label: undefined, items: WORKSPACE_NAV },
		...(activeProjectId
			? [
					{
						label: activeProjectName ?? "Project",
						items: PROJECT_NAV.map((item) => ({
							...item,
							to: `/projects/${activeProjectId}/${item.to}`,
						})),
					},
				]
			: []),
		{ label: "Workspace", items: ORGANIZATION_NAV },
		...(isSuperAdmin ? [{ label: "Platform", items: PLATFORM_NAV }] : []),
	];

	return (
		<aside
			className={`tp-sidebar ${isOpen ? "is-open" : ""} ${isCollapsed ? "is-collapsed" : ""}`}
			aria-label="Sidebar"
		>
			<div className="tp-sidebar-top">
				<Link
					to="/home"
					className="tp-sidebar-brand"
					aria-label="tinypush home"
					onClick={onCloseMobile}
				>
					{isCollapsed ? (
						<img src="/brand/app-icon.svg" alt="" className="is-mark" />
					) : (
						<>
							<img
								src="/brand/wordmark-light.svg"
								alt=""
								className="tp-logo-light"
							/>
							<img
								src="/brand/wordmark-dark.svg"
								alt=""
								className="tp-logo-dark"
							/>
						</>
					)}
				</Link>
				<button
					type="button"
					className="tp-icon-btn tp-mobile-only"
					aria-label="Close navigation"
					onClick={onCloseMobile}
				>
					<Icon name="close" />
				</button>
			</div>

			<nav className="tp-sidebar-scroll" aria-label="Main">
				{groups.map((group) => (
					<div key={group.label ?? "home"} className="tp-nav-group">
						{group.label && <span className="tp-nav-label">{group.label}</span>}
						{group.items.map((item) => (
							<SideLink key={item.to} {...item} onClick={onCloseMobile} />
						))}
					</div>
				))}
			</nav>

			<div className="tp-sidebar-footer">
				{isSetupVisible && (
					<SetupWidget
						setup={setup}
						onNavigate={onCloseMobile}
						onDismiss={() => {
							session.dismissSetupWidget();
							setIsSetupDismissed(true);
						}}
					/>
				)}
				<Link
					to="/system"
					className="tp-side-link"
					title={statusLabel}
					onClick={onCloseMobile}
				>
					<span className="tp-side-dot">
						<StatusDot status={systemStatus} />
					</span>
					<span>{statusLabel}</span>
				</Link>
				{DOC_LINKS.map((link) => (
					<a
						key={link.href}
						href={link.href}
						target="_blank"
						rel="noopener noreferrer"
						className="tp-side-link"
						title={link.label}
					>
						<Icon name={link.icon} />
						<span>{link.label}</span>
					</a>
				))}
				<button
					type="button"
					className="tp-side-link tp-collapse-btn"
					aria-expanded={!isCollapsed}
					title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
					onClick={onToggleCollapse}
				>
					<Icon name="panel" />
					<span>Collapse</span>
				</button>
			</div>
		</aside>
	);
}

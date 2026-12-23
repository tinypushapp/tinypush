import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { Icon, ThemeToggle } from "../../components/shared/index.ts";
import type { OrganizationSummary } from "../../features/team/index.ts";
import { type ProjectSummary, ProjectSwitcher } from "./ProjectSwitcher.tsx";

interface TopbarProps {
	orgName: string | undefined;
	/** Name of the open organization's plan; undefined while loading. */
	plan: string | undefined;
	organizations: OrganizationSummary[];
	activeOrganizationId: string | undefined;
	onSwitchOrganization: (organizationId: string) => void;
	userEmail: string | undefined;
	projects: ProjectSummary[];
	activeProject: ProjectSummary | undefined;
	/** Name of the open project page; undefined outside a project. */
	section: string | undefined;
	onOpenMobileNav: () => void;
	onSelectProject: (projectId: string) => void;
	onOpenCreateProject: () => void;
	onLogout: () => void;
	isSuperAdmin: boolean;
}

export function Topbar({
	orgName,
	plan,
	organizations,
	activeOrganizationId,
	onSwitchOrganization,
	userEmail,
	projects,
	activeProject,
	section,
	onOpenMobileNav,
	onSelectProject,
	onOpenCreateProject,
	onLogout,
	isSuperAdmin,
}: TopbarProps) {
	const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
	const userMenuRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (!isUserMenuOpen) return;

		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") setIsUserMenuOpen(false);
		};
		const onMouseDown = (e: MouseEvent) => {
			if (
				userMenuRef.current &&
				!userMenuRef.current.contains(e.target as Node)
			) {
				setIsUserMenuOpen(false);
			}
		};

		window.addEventListener("keydown", onKey);
		window.addEventListener("mousedown", onMouseDown);
		return () => {
			window.removeEventListener("keydown", onKey);
			window.removeEventListener("mousedown", onMouseDown);
		};
	}, [isUserMenuOpen]);

	const userInitial = (userEmail?.[0] ?? "U").toUpperCase();

	return (
		<header className="tp-dash-topbar">
			<div className="tp-topbar-inner">
				<div className="tp-topbar-left">
					<button
						type="button"
						className="tp-icon-btn tp-mobile-only"
						aria-label="Open navigation"
						onClick={onOpenMobileNav}
					>
						<Icon name="menu" size={18} />
					</button>

					<nav className="tp-crumbs" aria-label="Breadcrumb">
						<Link to="/home" className="tp-crumb is-org">
							{orgName ?? "Workspace"}
						</Link>
						<span className="tp-crumb-sep" aria-hidden="true">
							/
						</span>
						<ProjectSwitcher
							projects={projects}
							activeProject={activeProject}
							onSelectProject={onSelectProject}
							onOpenCreateProject={onOpenCreateProject}
						/>
						{section && (
							<>
								<span className="tp-crumb-sep is-section" aria-hidden="true">
									/
								</span>
								<span className="tp-crumb is-section" aria-current="page">
									{section}
								</span>
							</>
						)}
					</nav>
				</div>

				<div className="tp-topbar-right">
					<div className="tp-topbar-theme">
						<ThemeToggle />
					</div>
					<div className="tp-menu-wrap" ref={userMenuRef}>
						<button
							type="button"
							className="tp-topbar-user"
							aria-expanded={isUserMenuOpen}
							aria-haspopup="menu"
							aria-label="Account menu"
							title={userEmail}
							onClick={() => setIsUserMenuOpen((prev) => !prev)}
						>
							<span className="tp-user-avatar is-sm" aria-hidden="true">
								{userInitial}
							</span>
							<Icon name="chevronDown" size={13} className="tp-chevron" />
						</button>

						{isUserMenuOpen && (
							<div className="tp-dropdown-menu is-right" role="menu">
								<div className="tp-user-dropdown-head">
									<div className="tp-user-org-row">
										<span className="tp-user-org">
											{orgName ?? "Workspace"}
										</span>
										{plan && <span className="tp-plan-badge">{plan}</span>}
									</div>
									<span className="tp-user-email">{userEmail ?? ""}</span>
								</div>
								<div className="tp-dropdown-divider" />
								{organizations.length > 1 && (
									<>
										<span className="tp-dropdown-label">
											Switch organization
										</span>
										{organizations.map((o) => {
											const isCurrent = o.id === activeOrganizationId;
											return (
												<button
													key={o.id}
													type="button"
													role="menuitem"
													className={`tp-dropdown-item ${isCurrent ? "is-current" : ""}`}
													onClick={() => {
														setIsUserMenuOpen(false);
														if (!isCurrent) onSwitchOrganization(o.id);
													}}
												>
													<span className="tp-dropdown-item-name">
														{o.name}
													</span>
													{isCurrent && <Icon name="check" size={14} />}
												</button>
											);
										})}
										<div className="tp-dropdown-divider" />
									</>
								)}
								<Link
									to="/settings"
									role="menuitem"
									className="tp-dropdown-item"
									onClick={() => setIsUserMenuOpen(false)}
								>
									Organization settings
								</Link>
								<Link
									to="/system"
									role="menuitem"
									className="tp-dropdown-item"
									onClick={() => setIsUserMenuOpen(false)}
								>
									System health
								</Link>
								{isSuperAdmin && (
									<Link
										to="/admin"
										role="menuitem"
										className="tp-dropdown-item"
										onClick={() => setIsUserMenuOpen(false)}
									>
										Admin console
									</Link>
								)}
								<div className="tp-dropdown-divider" />
								<div className="tp-dropdown-theme">
									<span>Theme</span>
									<ThemeToggle />
								</div>
								<button
									type="button"
									role="menuitem"
									className="tp-dropdown-item is-danger"
									onClick={() => {
										setIsUserMenuOpen(false);
										onLogout();
									}}
								>
									Log out
								</button>
							</div>
						)}
					</div>
				</div>
			</div>
		</header>
	);
}

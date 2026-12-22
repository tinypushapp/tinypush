import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { ThemeToggle } from "../../components/shared/index.ts";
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
						className="tp-mobile-trigger"
						aria-label="Open navigation"
						onClick={onOpenMobileNav}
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

					<ProjectSwitcher
						projects={projects}
						activeProject={activeProject}
						onSelectProject={onSelectProject}
						onOpenCreateProject={onOpenCreateProject}
					/>
				</div>

				<div className="tp-topbar-right">
					<ThemeToggle />
					<div className="tp-menu-wrap" ref={userMenuRef}>
						<button
							type="button"
							className="tp-topbar-user"
							aria-expanded={isUserMenuOpen}
							aria-haspopup="menu"
							onClick={() => setIsUserMenuOpen((prev) => !prev)}
						>
							<span className="tp-user-avatar is-sm" aria-hidden="true">
								{userInitial}
							</span>
							<span className="tp-topbar-email" title={userEmail ?? ""}>
								{userEmail ?? "Loading..."}
							</span>
							<svg
								width="13"
								height="13"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								strokeWidth="2"
								strokeLinecap="round"
								strokeLinejoin="round"
								aria-hidden="true"
								className="tp-chevron"
							>
								<polyline points="6 9 12 15 18 9" />
							</svg>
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
													{isCurrent && (
														<span className="tp-check-mark" aria-hidden="true">
															✓
														</span>
													)}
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
									Org Settings
								</Link>
								<Link
									to="/system"
									role="menuitem"
									className="tp-dropdown-item"
									onClick={() => setIsUserMenuOpen(false)}
								>
									System Health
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

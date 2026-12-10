import { useEffect, useRef, useState } from "react";

export interface ProjectSummary {
	id: string;
	name: string;
}

interface ProjectSwitcherProps {
	projects: ProjectSummary[];
	activeProject: ProjectSummary | undefined;
	onSelectProject: (projectId: string) => void;
	onOpenCreateProject: () => void;
}

export function ProjectSwitcher({
	projects,
	activeProject,
	onSelectProject,
	onOpenCreateProject,
}: ProjectSwitcherProps) {
	const [isOpen, setIsOpen] = useState(false);
	const [query, setQuery] = useState("");
	const containerRef = useRef<HTMLDivElement>(null);
	const searchInputRef = useRef<HTMLInputElement>(null);

	useEffect(() => {
		if (!isOpen) {
			setQuery("");
			return;
		}
		searchInputRef.current?.focus();

		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") setIsOpen(false);
		};
		const onMouseDown = (e: MouseEvent) => {
			if (
				containerRef.current &&
				!containerRef.current.contains(e.target as Node)
			) {
				setIsOpen(false);
			}
		};

		window.addEventListener("keydown", onKeyDown);
		window.addEventListener("mousedown", onMouseDown);
		return () => {
			window.removeEventListener("keydown", onKeyDown);
			window.removeEventListener("mousedown", onMouseDown);
		};
	}, [isOpen]);

	const normalized = query.trim().toLowerCase();
	const filtered = normalized
		? projects.filter((p) => p.name.toLowerCase().includes(normalized))
		: projects;

	return (
		<div className="tp-menu-wrap" ref={containerRef}>
			<button
				type="button"
				className="tp-project-trigger"
				aria-expanded={isOpen}
				aria-haspopup="menu"
				onClick={() => setIsOpen((prev) => !prev)}
			>
				<span>{activeProject?.name ?? "All Projects"}</span>
				<svg
					width="14"
					height="14"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					strokeWidth="1.9"
					strokeLinecap="round"
					strokeLinejoin="round"
					aria-hidden="true"
					className="tp-chevron"
				>
					<path d="M7 15l5 5 5-5" />
					<path d="M7 9l5-5 5 5" />
				</svg>
			</button>

			{isOpen && (
				<div className="tp-switcher-popover" role="menu">
					<div className="tp-switcher-search">
						<svg
							width="14"
							height="14"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							strokeWidth="2"
							strokeLinecap="round"
							strokeLinejoin="round"
							aria-hidden="true"
							className="tp-switcher-search-icon"
						>
							<circle cx="11" cy="11" r="8" />
							<line x1="21" y1="21" x2="16.65" y2="16.65" />
						</svg>
						<input
							ref={searchInputRef}
							type="text"
							value={query}
							onChange={(e) => setQuery(e.target.value)}
							onKeyDown={(e) => {
								if (e.key === "Enter" && filtered[0]) {
									e.preventDefault();
									setIsOpen(false);
									onSelectProject(filtered[0].id);
								}
							}}
							placeholder="Find Project..."
							aria-label="Find project"
							className="tp-switcher-input"
						/>
						<button
							type="button"
							className="tp-kbd-esc"
							onClick={() => setIsOpen(false)}
							tabIndex={-1}
						>
							Esc
						</button>
					</div>

					<div className="tp-switcher-list">
						{filtered.length === 0 ? (
							<div className="tp-switcher-empty">No projects found</div>
						) : (
							filtered.map((p) => {
								const isCurrent = p.id === activeProject?.id;
								return (
									<button
										key={p.id}
										type="button"
										role="menuitem"
										className={`tp-dropdown-item ${isCurrent ? "is-current" : ""}`}
										onClick={() => {
											setIsOpen(false);
											onSelectProject(p.id);
										}}
									>
										<span className="tp-dropdown-item-name">{p.name}</span>
										{isCurrent && (
											<span className="tp-check-mark" aria-hidden="true">
												✓
											</span>
										)}
									</button>
								);
							})
						)}
					</div>

					<div className="tp-dropdown-divider" />

					<button
						type="button"
						role="menuitem"
						className="tp-dropdown-item is-accent"
						onClick={() => {
							setIsOpen(false);
							onOpenCreateProject();
						}}
					>
						<span className="tp-switcher-item-left">
							<span className="tp-switcher-plus" aria-hidden="true">
								+
							</span>
							<span>Create Project</span>
						</span>
					</button>
				</div>
			)}
		</div>
	);
}

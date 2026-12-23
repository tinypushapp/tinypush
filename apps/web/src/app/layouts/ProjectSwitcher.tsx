import { useEffect, useRef, useState } from "react";
import { Icon } from "../../components/shared/index.ts";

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
				<span>{activeProject?.name ?? "Projects"}</span>
				<Icon name="chevronsUpDown" size={14} className="tp-chevron" />
			</button>

			{isOpen && (
				<div className="tp-switcher-popover" role="menu">
					<div className="tp-switcher-search">
						<Icon name="search" size={14} className="tp-switcher-search-icon" />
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
							placeholder="Find project..."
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
										{isCurrent && <Icon name="check" size={14} />}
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
							<Icon name="plus" size={14} />
							<span>New project</span>
						</span>
					</button>
				</div>
			)}
		</div>
	);
}

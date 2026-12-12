import { useEffect, useRef, useState } from "react";

export interface SelectOption<T extends string = string> {
	value: T;
	label: string;
}

interface SelectProps<T extends string = string> {
	options: SelectOption<T>[];
	value: T;
	onChange: (value: T) => void;
	ariaLabel?: string;
	prefix?: string;
}

export function Select<T extends string = string>({
	options,
	value,
	onChange,
	ariaLabel,
	prefix,
}: SelectProps<T>) {
	const [isOpen, setIsOpen] = useState(false);
	const containerRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		if (!isOpen) return;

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

	const active = options.find((opt) => opt.value === value);

	return (
		<div className="tp-menu-wrap" ref={containerRef}>
			<button
				type="button"
				className="tp-project-trigger"
				aria-label={ariaLabel}
				aria-expanded={isOpen}
				aria-haspopup="listbox"
				onClick={() => setIsOpen((prev) => !prev)}
			>
				<span>
					{prefix ? `${prefix}: ` : ""}
					{active?.label ?? value}
				</span>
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
				<div
					className="tp-switcher-popover"
					role="listbox"
					aria-label={ariaLabel}
					style={{ right: 0, left: "auto", width: 180 }}
				>
					<div className="tp-switcher-list">
						{options.map((opt) => {
							const isSelected = opt.value === value;
							return (
								<button
									key={opt.value}
									type="button"
									role="option"
									aria-selected={isSelected}
									className={`tp-dropdown-item ${isSelected ? "is-current" : ""}`}
									onClick={() => {
										onChange(opt.value);
										setIsOpen(false);
									}}
								>
									<span className="tp-dropdown-item-name">{opt.label}</span>
									{isSelected && (
										<span className="tp-check-mark" aria-hidden="true">
											✓
										</span>
									)}
								</button>
							);
						})}
					</div>
				</div>
			)}
		</div>
	);
}

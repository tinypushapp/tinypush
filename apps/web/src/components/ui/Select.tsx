import { useEffect, useRef, useState } from "react";
import { Icon } from "../shared/Icons.tsx";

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
				<Icon name="chevronsUpDown" size={14} className="tp-chevron" />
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
									{isSelected && <Icon name="check" size={14} />}
								</button>
							);
						})}
					</div>
				</div>
			)}
		</div>
	);
}

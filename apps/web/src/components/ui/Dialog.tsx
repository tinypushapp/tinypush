import { type ReactNode, useEffect, useId } from "react";
import "./dialog.css";

interface DialogProps {
	open: boolean;
	onClose: () => void;
	title: string;
	description?: string;
	children: ReactNode;
}

export function Dialog({
	open,
	onClose,
	title,
	description,
	children,
}: DialogProps) {
	const titleId = useId();

	useEffect(() => {
		if (!open) return;
		const onKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape") onClose();
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [open, onClose]);

	if (!open) return null;

	return (
		// biome-ignore lint/a11y/useKeyWithClickEvents: Escape key is handled globally above
		// biome-ignore lint/a11y/noStaticElementInteractions: backdrop dismisses modal on click
		<div
			className="tp-dialog-backdrop"
			onClick={(e) => {
				if (e.target === e.currentTarget) onClose();
			}}
		>
			<div
				className="tp-dialog-panel"
				role="dialog"
				aria-modal="true"
				aria-labelledby={titleId}
			>
				<div className="tp-dialog-head">
					<div>
						<h2 id={titleId} className="tp-dialog-title">
							{title}
						</h2>
						{description && <p className="tp-dialog-desc">{description}</p>}
					</div>
					<button
						type="button"
						className="tp-dialog-close"
						aria-label="Close dialog"
						onClick={onClose}
					>
						×
					</button>
				</div>
				{children}
			</div>
		</div>
	);
}

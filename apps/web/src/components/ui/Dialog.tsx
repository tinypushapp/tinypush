import { type ReactNode, useEffect, useId, useRef } from "react";
import { Icon } from "../shared/Icons.tsx";
import "./dialog.css";

interface DialogProps {
	open: boolean;
	onClose: () => void;
	title: string;
	description?: string;
	/** "drawer" slides in from the right and leaves the page visible beside it. */
	variant?: "center" | "drawer";
	children: ReactNode;
}

export function Dialog({ open, ...props }: DialogProps) {
	return open ? <OpenDialog {...props} /> : null;
}

/** A native modal dialog: the browser traps focus and gives it back on close. */
function OpenDialog({
	onClose,
	title,
	description,
	variant = "center",
	children,
}: Omit<DialogProps, "open">) {
	const titleId = useId();
	const ref = useRef<HTMLDialogElement>(null);

	useEffect(() => {
		const dialog = ref.current;
		if (!dialog) return;
		// React's autoFocus runs before showModal, which would move the focus to
		// the close button. Without one, start in the first text field.
		const focused = dialog.contains(document.activeElement)
			? document.activeElement
			: dialog.querySelector("input, textarea");
		dialog.showModal();
		if (focused instanceof HTMLElement) focused.focus();
		return () => dialog.close();
	}, []);

	return (
		<dialog
			ref={ref}
			className={`tp-dialog is-${variant}`}
			aria-labelledby={titleId}
			onCancel={(e) => {
				e.preventDefault();
				onClose();
			}}
			onMouseDown={(e) => {
				if (e.target === e.currentTarget) onClose();
			}}
		>
			<div className="tp-dialog-panel">
				<div className="tp-dialog-head">
					<div>
						<h2 id={titleId} className="tp-dialog-title">
							{title}
						</h2>
						{description && <p className="tp-dialog-desc">{description}</p>}
					</div>
					<button
						type="button"
						className="tp-icon-btn"
						aria-label="Close"
						onClick={onClose}
					>
						<Icon name="close" />
					</button>
				</div>
				{children}
			</div>
		</dialog>
	);
}

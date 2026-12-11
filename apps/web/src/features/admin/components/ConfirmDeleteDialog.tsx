import { useState } from "react";
import { errorMessage } from "../../../api.ts";
import { Dialog } from "../../../components/ui/index.ts";

interface ConfirmDeleteDialogProps {
	target: { id: string; name: string } | null;
	kind: string;
	consequence: string;
	isPending: boolean;
	error: unknown;
	onConfirm: (id: string) => void;
	onClose: () => void;
}

/** Destructive admin action: the name must be typed to enable Delete. */
export function ConfirmDeleteDialog({
	target,
	kind,
	consequence,
	isPending,
	error,
	onConfirm,
	onClose,
}: ConfirmDeleteDialogProps) {
	const [typed, setTyped] = useState("");
	const close = () => {
		setTyped("");
		onClose();
	};
	return (
		<Dialog
			open={!!target}
			onClose={close}
			title={`Delete ${kind}`}
			description={consequence}
		>
			{target && (
				<form
					className="tp-field"
					onSubmit={(e) => {
						e.preventDefault();
						if (typed === target.name) onConfirm(target.id);
					}}
				>
					<label className="tp-label" htmlFor="tp-confirm-name">
						Type <strong>{target.name}</strong> to confirm
					</label>
					<input
						id="tp-confirm-name"
						className="tp-input"
						autoComplete="off"
						value={typed}
						onChange={(e) => setTyped(e.target.value)}
					/>
					{error ? <p className="error">{errorMessage(error)}</p> : null}
					<div className="tp-admin-dialog-actions">
						<button
							type="button"
							className="tp-btn tp-btn-secondary"
							onClick={close}
						>
							Cancel
						</button>
						<button
							type="submit"
							className="tp-btn tp-btn-danger"
							disabled={typed !== target.name || isPending}
						>
							{isPending ? "Deleting..." : `Delete ${kind}`}
						</button>
					</div>
				</form>
			)}
		</Dialog>
	);
}

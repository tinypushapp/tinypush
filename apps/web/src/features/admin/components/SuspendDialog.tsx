import { useState } from "react";
import { errorMessage } from "../../../api.ts";
import { Dialog } from "../../../components/ui/index.ts";

interface SuspendDialogProps {
	target: { id: string; name: string } | null;
	isPending: boolean;
	error: unknown;
	onConfirm: (id: string, reason: string) => void;
	onClose: () => void;
}

export function SuspendDialog({
	target,
	isPending,
	error,
	onConfirm,
	onClose,
}: SuspendDialogProps) {
	const [reason, setReason] = useState("");
	const close = () => {
		setReason("");
		onClose();
	};
	return (
		<Dialog
			open={!!target}
			onClose={close}
			title={`Suspend ${target?.name ?? "organization"}`}
			description="Its API keys, inbox streams and dashboard stop working at once. Nothing is deleted, and you can reinstate it at any time."
		>
			{target && (
				<form
					className="tp-field"
					onSubmit={(e) => {
						e.preventDefault();
						onConfirm(target.id, reason.trim());
					}}
				>
					<label className="tp-label" htmlFor="tp-suspend-reason">
						Reason (shown to the organization)
					</label>
					<textarea
						id="tp-suspend-reason"
						className="tp-textarea"
						rows={3}
						maxLength={500}
						placeholder="e.g. Spam reports, unpaid invoices"
						value={reason}
						onChange={(e) => setReason(e.target.value)}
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
							disabled={isPending}
						>
							{isPending ? "Suspending..." : "Suspend organization"}
						</button>
					</div>
				</form>
			)}
		</Dialog>
	);
}

import { ErrorBanner } from "../../../components/shared/index.ts";
import { Dialog } from "../../../components/ui/index.ts";
import type { Member } from "../services/team.service.ts";

interface RemoveMemberDialogProps {
	member: Member | null;
	isSelf: boolean;
	organizationName: string;
	isPending: boolean;
	error: unknown;
	onConfirm: () => void;
	onClose: () => void;
}

export function RemoveMemberDialog({
	member,
	isSelf,
	organizationName,
	isPending,
	error,
	onConfirm,
	onClose,
}: RemoveMemberDialogProps) {
	return (
		<Dialog
			open={!!member}
			onClose={onClose}
			title={isSelf ? `Leave ${organizationName}` : "Remove member"}
			description={
				isSelf
					? "You lose access to its projects right away. An owner can invite you again."
					: `${member?.email} loses access to ${organizationName} right away. API keys keep working, so revoke any they may have copied.`
			}
		>
			<ErrorBanner error={error} />
			<div className="tp-inline-form tp-team-dialog-actions">
				<button
					type="button"
					className="tp-btn tp-btn-secondary"
					onClick={onClose}
				>
					Cancel
				</button>
				<button
					type="button"
					className="tp-btn tp-btn-danger"
					disabled={isPending}
					onClick={onConfirm}
				>
					{isSelf ? "Leave" : "Remove"}
				</button>
			</div>
		</Dialog>
	);
}

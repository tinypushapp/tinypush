import { useState } from "react";
import { ErrorBanner } from "../../../components/shared/index.ts";
import { useTeam } from "../hooks/useTeam.ts";
import type { Member } from "../services/team.service.ts";
import { InvitationsTable } from "./InvitationsTable.tsx";
import { InviteForm } from "./InviteForm.tsx";
import { MembersTable } from "./MembersTable.tsx";
import { RemoveMemberDialog } from "./RemoveMemberDialog.tsx";
import "../team.css";

interface TeamCardProps {
	organizationName: string;
	/** Null when the plan has no limit. */
	memberLimit: number | null;
	currentUserId: string;
	isOwner: boolean;
}

export function TeamCard({
	organizationName,
	memberLimit,
	currentUserId,
	isOwner,
}: TeamCardProps) {
	const team = useTeam(isOwner);
	const [removing, setRemoving] = useState<Member | null>(null);

	const members = team.members.data?.data ?? [];
	const invitations = team.invitations.data?.data ?? [];
	const owners = members.filter((m) => m.role === "owner");
	const isLeaving = removing?.userId === currentUserId;
	const removal = isLeaving ? team.leave : team.remove;

	// Open invitations hold a seat until they are accepted or expire.
	const seatsUsed =
		members.length + invitations.filter((i) => !i.expired).length;
	const isFull = memberLimit !== null && seatsUsed >= memberLimit;

	function handleClose() {
		setRemoving(null);
		team.leave.reset();
		team.remove.reset();
	}

	return (
		<section className="tp-card">
			<div className="tp-card-head">
				<div>
					<h2 className="tp-card-title">Team</h2>
					<p className="tp-card-desc">
						Members can use every project and its API keys. Owners also manage
						the team, billing and settings, and can delete projects.
					</p>
				</div>
				{memberLimit !== null && isOwner && (
					<span className="tp-pill">
						{seatsUsed} / {memberLimit} seats
					</span>
				)}
			</div>

			<div className="tp-team-stack">
				{isOwner && team.members.isSuccess && (
					<InviteForm
						isFull={isFull}
						isPending={team.invite.isPending}
						sentTo={team.invite.data?.email}
						error={team.invite.error}
						onInvite={team.invite.mutateAsync}
					/>
				)}

				<ErrorBanner
					error={team.members.error ?? team.invitations.error}
					onRetry={() => {
						void team.members.refetch();
						if (isOwner) void team.invitations.refetch();
					}}
				/>
				<ErrorBanner
					error={team.updateRole.error ?? team.cancelInvitation.error}
				/>

				{team.members.isLoading ? (
					<div className="tp-skel" style={{ height: 88 }} aria-busy="true" />
				) : (
					<MembersTable
						members={members}
						currentUserId={currentUserId}
						isOwner={isOwner}
						ownerCount={owners.length}
						isUpdating={team.updateRole.isPending}
						onChangeRole={(userId, role) =>
							team.updateRole.mutate({ userId, role })
						}
						onRemove={setRemoving}
					/>
				)}

				{invitations.length > 0 && (
					<InvitationsTable
						invitations={invitations}
						isPending={team.invite.isPending || team.cancelInvitation.isPending}
						onResend={(i) =>
							team.invite.mutate({ email: i.email, role: i.role })
						}
						onCancel={(i) => team.cancelInvitation.mutate(i.id)}
					/>
				)}
			</div>

			<RemoveMemberDialog
				member={removing}
				isSelf={isLeaving}
				organizationName={organizationName}
				isPending={removal.isPending}
				error={removal.error}
				onConfirm={() => {
					if (!removing) return;
					if (isLeaving) team.leave.mutate();
					else team.remove.mutate(removing.userId, { onSuccess: handleClose });
				}}
				onClose={handleClose}
			/>
		</section>
	);
}

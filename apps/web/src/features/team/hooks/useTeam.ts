import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { session } from "../../../session.ts";
import {
	type InviteInput,
	type OrgRole,
	teamService,
} from "../services/team.service.ts";

export function useTeam(isOwner: boolean) {
	const qc = useQueryClient();
	/** The organization carries the member count shown under Plan & Usage. */
	const refresh = () =>
		Promise.all(
			["team", "organization", "me"].map((key) =>
				qc.invalidateQueries({ queryKey: [key] }),
			),
		);

	const members = useQuery({
		queryKey: ["team", "members"],
		queryFn: () => teamService.listMembers(),
	});
	const invitations = useQuery({
		queryKey: ["team", "invitations"],
		queryFn: () => teamService.listInvitations(),
		enabled: isOwner,
	});

	const invite = useMutation({
		mutationFn: (input: InviteInput) => teamService.invite(input),
		onSuccess: refresh,
	});
	const cancelInvitation = useMutation({
		mutationFn: (id: string) => teamService.cancelInvitation(id),
		onSuccess: refresh,
	});
	const updateRole = useMutation({
		mutationFn: (v: { userId: string; role: OrgRole }) =>
			teamService.updateMember(v.userId, v.role),
		onSuccess: refresh,
	});
	const remove = useMutation({
		mutationFn: (userId: string) => teamService.removeMember(userId),
		onSuccess: refresh,
	});
	const leave = useMutation({
		mutationFn: () => teamService.leave(),
		onSuccess: ({ token }) => session.reopen(token),
	});

	return {
		members,
		invitations,
		invite,
		cancelInvitation,
		updateRole,
		remove,
		leave,
	};
}

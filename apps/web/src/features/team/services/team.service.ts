import {
	cancelInvitation,
	createInvitation,
	type ListInvitationsResponse,
	type ListMembersResponse,
	type ListOrganizationsResponse,
	leaveOrganization,
	listInvitations,
	listMembers,
	listOrganizations,
	removeMember,
	switchOrganization,
	updateMember,
} from "@tinypush/sdk";
import { unwrap } from "../../../api.ts";

export type Member = ListMembersResponse["data"][number];
export type Invitation = ListInvitationsResponse["data"][number];
export type OrganizationSummary = ListOrganizationsResponse["data"][number];
export type OrgRole = Member["role"];

export interface InviteInput {
	email: string;
	role: OrgRole;
}

export const teamService = {
	listMembers() {
		return unwrap(listMembers());
	},
	updateMember(userId: string, role: OrgRole) {
		return unwrap(updateMember({ path: { userId }, body: { role } }));
	},
	removeMember(userId: string) {
		return unwrap(removeMember({ path: { userId } }));
	},
	leave() {
		return unwrap(leaveOrganization());
	},
	listInvitations() {
		return unwrap(listInvitations());
	},
	/** Also renews and resends an open invitation. */
	invite(body: InviteInput) {
		return unwrap(createInvitation({ body }));
	},
	cancelInvitation(invitationId: string) {
		return unwrap(cancelInvitation({ path: { invitationId } }));
	},
	listOrganizations() {
		return unwrap(listOrganizations());
	},
	switchOrganization(organizationId: string) {
		return unwrap(switchOrganization({ body: { organizationId } }));
	},
};

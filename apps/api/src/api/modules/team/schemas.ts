import { z } from "zod";
import { ORG_ROLES } from "../../../core/db/schema.js";
import { credentials, personName } from "../auth/schemas.js";

const role = z.enum(ORG_ROLES);
const token = z.string().min(1).max(2048);

export const memberList = z.object({
	data: z.array(
		z.object({
			userId: z.uuid(),
			email: z.string(),
			name: z.string().nullable(),
			role,
			joinedAt: z.date(),
		}),
	),
});

export const memberParams = z.object({ userId: z.uuid() });
export const updateMemberBody = z.object({ role });

export const invitation = z.object({
	id: z.uuid(),
	email: z.string(),
	role,
	expiresAt: z.date(),
	expired: z.boolean(),
});
export const invitationList = z.object({ data: z.array(invitation) });
export const createInvitationBody = z.object({
	email: credentials.shape.email,
	role: role.default("member"),
});
export const invitationParams = z.object({ invitationId: z.uuid() });

export const invitationTokenBody = z.object({ token });
export const invitationPreview = z.object({
	organizationName: z.string(),
	email: z.string(),
	hasAccount: z
		.boolean()
		.describe("The invited address has an account: log in, then join"),
});
export const acceptInvitationBody = z.object({
	token,
	name: personName,
	password: credentials.shape.password,
});

export const organizationList = z.object({
	data: z.array(z.object({ id: z.uuid(), name: z.string(), role })),
});
export const switchOrganizationBody = z.object({ organizationId: z.uuid() });

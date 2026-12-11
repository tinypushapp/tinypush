import { z } from "zod";

export const organization = z.object({
	id: z.uuid(),
	name: z.string(),
	suspendedAt: z.date().nullable(),
	suspendedReason: z.string().nullable(),
	createdAt: z.date(),
});
export const updateOrganizationBody = z.object({
	name: z.string().min(1).max(100),
});

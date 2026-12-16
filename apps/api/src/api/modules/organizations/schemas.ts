import { z } from "zod";

export const organizationUsage = z.object({
	edition: z.enum(["hosted", "self-hosted"]),
	notificationsThisMonth: z.number().int(),
	monthlyNotificationLimit: z.number().int().nullable(),
	projects: z.number().int(),
	projectLimit: z.number().int().nullable(),
});

export const organization = z.object({
	id: z.uuid(),
	name: z.string(),
	suspendedAt: z.date().nullable(),
	suspendedReason: z.string().nullable(),
	createdAt: z.date(),
	usage: organizationUsage,
});
export const updateOrganizationBody = z.object({
	name: z.string().min(1).max(100),
});

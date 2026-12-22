import { z } from "zod";
import { PLAN_NAMES } from "../../../core/db/schema.js";

export const organizationUsage = z.object({
	edition: z.enum(["hosted", "self-hosted"]),
	plan: z.enum(PLAN_NAMES),
	previewUntil: z
		.date()
		.nullable()
		.describe("Early-preview limits apply until then"),
	allowOverage: z.boolean(),
	overageAvailable: z.boolean(),
	hasSubscription: z.boolean(),
	paymentOnHold: z.boolean(),
	notificationsThisMonth: z.number().int(),
	monthlyNotificationLimit: z.number().int().nullable(),
	projects: z.number().int(),
	projectLimit: z.number().int().nullable(),
	concurrentSse: z.number().int(),
	concurrentSseLimit: z.number().int().nullable(),
	teamMembers: z.number().int(),
	teamMemberLimit: z.number().int().nullable(),
	retentionDays: z.number().int().nullable(),
});

export const organization = z.object({
	id: z.uuid(),
	name: z.string(),
	suspendedAt: z.date().nullable(),
	suspendedReason: z.string().nullable(),
	createdAt: z.date(),
	usage: organizationUsage,
});
export const updateOrganizationBody = z
	.object({
		name: z.string().min(1).max(100).optional(),
		allowOverage: z.boolean().optional(),
	})
	.refine((v) => v.name !== undefined || v.allowOverage !== undefined, {
		message: "Provide at least one field to update",
	});

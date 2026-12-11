import { z } from "zod";
import { pageQuery } from "../../http/pagination.js";

export const adminListQuery = pageQuery.extend({
	search: z
		.string()
		.trim()
		.max(200)
		.optional()
		.describe("Name or email contains"),
});

export const adminOverview = z.object({
	totals: z.object({
		organizations: z.number().int(),
		users: z.number().int(),
		projects: z.number().int(),
		activeApiKeys: z.number().int(),
		notifications: z
			.number()
			.int()
			.describe("Exact below 100k rows, otherwise a planner estimate"),
		onlineUsers: z.number().int(),
	}),
	last24h: z.object({
		notifications: z.number().int(),
		signups: z.number().int(),
		projects: z.number().int(),
	}),
	daily: z
		.array(
			z.object({
				date: z.iso.date(),
				notifications: z.number().int(),
				signups: z.number().int(),
			}),
		)
		.describe("Last 30 days, UTC, oldest first, every day present"),
	topProjects: z.array(
		z.object({
			id: z.uuid(),
			name: z.string(),
			organizationName: z.string(),
			sent: z.number().int(),
		}),
	),
	generatedAt: z.date(),
});

export const adminOrganization = z.object({
	id: z.uuid(),
	name: z.string(),
	suspendedAt: z.date().nullable(),
	suspendedReason: z.string().nullable(),
	createdAt: z.date(),
	ownerEmail: z.string().nullable(),
	users: z.number().int(),
	projects: z.number().int(),
	sentLast24h: z.number().int(),
});

export const suspendBody = z.object({
	reason: z
		.string()
		.trim()
		.max(500)
		.optional()
		.describe("Shown to the organization's users"),
});

export const adminOrgListQuery = pageQuery.extend({
	search: z.string().trim().max(200).optional(),
	status: z.enum(["active", "suspended"]).optional(),
});

export const adminProject = z.object({
	id: z.uuid(),
	name: z.string(),
	organizationId: z.uuid(),
	organizationName: z.string(),
	organizationSuspended: z.boolean(),
	createdAt: z.date(),
	activeApiKeys: z.number().int(),
	sentLast24h: z.number().int(),
	lastNotificationAt: z.date().nullable(),
});

export const adminUser = z.object({
	id: z.uuid(),
	email: z.string(),
	role: z.enum(["member", "admin"]),
	isSuperAdmin: z.boolean(),
	organizationId: z.uuid(),
	organizationName: z.string(),
	createdAt: z.date(),
});

export const idParams = z.object({ id: z.uuid() });
export const updateUserBody = z.object({ role: z.enum(["member", "admin"]) });

export const logsQuery = z.object({
	source: z.enum(["api", "worker"]).optional(),
	level: z
		.enum(["debug", "info", "warn", "error"])
		.optional()
		.describe("Minimum level"),
	search: z
		.string()
		.trim()
		.max(200)
		.optional()
		.describe("Case-insensitive substring, e.g. a request id"),
	since: z.coerce
		.date()
		.optional()
		.describe("Only logs at or after this time (ISO 8601)"),
	before: z.coerce
		.number()
		.int()
		.optional()
		.describe("`nextCursor` from the previous page"),
	after: z.coerce
		.number()
		.int()
		.optional()
		.describe("Only logs newer than this id (for live tailing)"),
	limit: z.coerce.number().int().min(1).max(500).default(200),
});

export const logEntry = z.object({
	id: z.number().int(),
	source: z.enum(["api", "worker"]),
	instanceId: z.string(),
	level: z.enum(["debug", "info", "warn", "error"]),
	message: z.string(),
	createdAt: z.date(),
});

export const logPage = z.object({
	data: z.array(logEntry),
	nextCursor: z.number().int().nullable(),
});

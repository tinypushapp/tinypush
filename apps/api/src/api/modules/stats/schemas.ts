import { z } from "zod";
import { notificationFilters } from "../notifications/schemas.js";

const isTimeZone = (tz: string) => {
	try {
		new Intl.DateTimeFormat("en", { timeZone: tz });
		return true;
	} catch {
		return false;
	}
};

export const statsQuery = notificationFilters.extend({
	tz: z
		.string()
		.default("UTC")
		.refine(isTimeZone, "unknown time zone")
		.describe("IANA time zone for daily buckets, e.g. Asia/Kolkata"),
});

const counts = {
	sent: z.number().int(),
	seen: z.number().int(),
	read: z.number().int(),
	archived: z.number().int(),
};

export const statsResponse = z.object({
	totals: z.object(counts),
	daily: z
		.array(z.object({ date: z.iso.date(), ...counts }))
		.describe("Only days with at least one notification"),
	categories: z.array(z.object({ category: z.string().nullable(), ...counts })),
});

export const usersQuery = notificationFilters.omit({ userId: true }).extend({
	search: z.string().max(255).optional().describe("User id prefix"),
	cursor: z.string().optional().describe("`nextCursor` from the previous page"),
	limit: z.coerce.number().int().min(1).max(100).default(25),
});

export const usersResponse = z.object({
	data: z.array(
		z.object({
			userId: z.string(),
			sent: z.number().int(),
			unread: z.number().int(),
			lastSentAt: z.date(),
		}),
	),
	nextCursor: z.string().nullable(),
});

export const presenceResponse = z.object({
	connections: z
		.number()
		.int()
		.describe("Open streams across all API instances"),
	users: z
		.number()
		.int()
		.describe("Distinct users with at least one open stream"),
	data: z
		.array(
			z.object({
				userId: z.string(),
				connections: z.number().int().describe("Tabs / devices"),
				connectedAt: z.date().describe("Earliest open connection"),
			}),
		)
		.describe("Online users, longest-connected first (at most 200)"),
});

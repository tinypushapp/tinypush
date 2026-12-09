import { z } from "zod";
import { page, pageQuery } from "../../http/pagination.js";

export const tokenBody = z.object({
	userId: z.string().min(1).max(255).describe("Your own id for the user"),
	expiresIn: z
		.number()
		.int()
		.min(60)
		.max(24 * 3600)
		.default(3600)
		.describe("Seconds until the token expires (60 to 86400, default 3600)"),
});
export const tokenResponse = z.object({
	token: z.string(),
	expiresAt: z.date(),
});

export const inboxItem = z.object({
	id: z.uuid(),
	category: z.string().nullable(),
	payload: z.unknown(),
	metadata: z.unknown(),
	createdAt: z.date(),
	seenAt: z.date().nullable(),
	readAt: z.date().nullable(),
	archivedAt: z.date().nullable(),
});
export const inboxPage = page(inboxItem);

export const inboxQuery = pageQuery.extend({
	status: z
		.enum(["inbox", "unread", "archived"])
		.default("inbox")
		.describe("inbox = not archived; unread = not read and not archived"),
	category: z.string().max(100).optional(),
});

export const inboxParams = z.object({ notificationId: z.uuid() });

export const updateBody = z
	.object({ seen: z.boolean(), read: z.boolean(), archived: z.boolean() })
	.partial()
	.refine(
		(b) => Object.keys(b).length > 0,
		"set at least one of seen, read, archived",
	)
	.describe(
		"true sets the timestamp (kept if already set), false clears it. read: true also marks seen.",
	);

export const markAllBody = z.object({
	action: z.enum(["seen", "read", "archived"]),
	category: z.string().max(100).optional(),
});

export const counts = z.object({
	unread: z.number().int(),
	unseen: z.number().int(),
});
export const updatedCount = z.object({ updated: z.number().int() });

export const streamQuery = z.object({
	token: z
		.string()
		.optional()
		.describe(
			"End-user token, for EventSource (which cannot send headers). Prefer the Authorization header.",
		),
	since: z
		.uuid()
		.optional()
		.describe(
			"Replay notifications newer than this id (same as the Last-Event-ID header)",
		),
});

export const pushConfig = z.object({
	publicKey: z
		.string()
		.describe(
			"The project's VAPID public key, for PushManager.subscribe({ applicationServerKey })",
		),
});

export const pushSubscriptionBody = z
	.object({
		endpoint: z.url().max(2048),
		keys: z.object({
			p256dh: z.string().min(1).max(256),
			auth: z.string().min(1).max(256),
		}),
	})
	.describe("PushSubscription.toJSON() from the browser");

export const pushUnsubscribeBody = z.object({ endpoint: z.url().max(2048) });

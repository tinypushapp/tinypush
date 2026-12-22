import { z } from "zod";
import { page, pageQuery } from "../../http/pagination.js";
import { projectParams } from "../projects/schemas.js";

const MAX_PAYLOAD_BYTES = 16 * 1024;
/** Payload + metadata of a broadcast, which must fit in one NOTIFY (8000 bytes). */
const MAX_TOAST_BYTES = 4 * 1024;
const jsonObject = z
	.record(z.string(), z.unknown())
	.refine((v) => Buffer.byteLength(JSON.stringify(v)) <= MAX_PAYLOAD_BYTES, {
		message: `must be at most ${MAX_PAYLOAD_BYTES} bytes as JSON`,
	});

export const sendBody = z.object({
	userIds: z
		.array(z.string().min(1).max(255))
		.min(1)
		.max(1000)
		.transform((ids) => [...new Set(ids)])
		.describe(
			"Your own ids for the recipients. One notification is created per user.",
		),
	category: z.string().max(100).optional(),
	payload: jsonObject.describe(
		"Rendered content (title, body, icon...). Stored as-is.",
	),
	metadata: jsonObject
		.default({})
		.describe(
			"Context for you, e.g. { postId }. Stored and returned with the notification.",
		),
	webPush: z
		.boolean()
		.default(false)
		.describe(
			"Also deliver as web push to recipients with a push subscription. Off unless set to true; the notification is always stored and sent over SSE.",
		),
});

export const broadcastBody = sendBody
	.omit({ userIds: true, webPush: true })
	.refine(
		(b) =>
			Buffer.byteLength(JSON.stringify(b.payload)) +
				Buffer.byteLength(JSON.stringify(b.metadata)) <=
			MAX_TOAST_BYTES,
		{
			path: ["payload"],
			message: `payload and metadata must total at most ${MAX_TOAST_BYTES} bytes as JSON`,
		},
	);

export const broadcastResponse = z.object({
	recipients: z
		.number()
		.int()
		.describe("Approximately how many users were connected."),
});

export const sendHeaders = z.object({
	"idempotency-key": z
		.string()
		.min(1)
		.max(255)
		.optional()
		.describe(
			"Retries with the same key return the original response instead of sending again.",
		),
});

export const sendResponse = z.object({
	data: z.array(z.object({ id: z.uuid(), userId: z.string() })),
	webPush: z
		.object({
			requested: z.boolean(),
			subscriptions: z
				.number()
				.int()
				.describe(
					"Total subscribed browsers across the targeted recipients (0 = skipped).",
				),
		})
		.optional(),
});

export const notification = z.object({
	id: z.uuid(),
	projectId: z.uuid(),
	userId: z.string(),
	category: z.string().nullable(),
	payload: z.unknown(),
	metadata: z.unknown(),
	webPushSubscriptions: z
		.number()
		.int()
		.nullable()
		.describe(
			"null = web push not requested; 0 = requested with 0 subscribed browsers (skipped); >0 = subscribed browsers at send time.",
		),
	createdAt: z.date(),
	seenAt: z.date().nullable(),
	readAt: z.date().nullable(),
	archivedAt: z.date().nullable(),
});
export const notificationPage = page(notification);

/** Filters shared by the list, stats and users endpoints. */
export const notificationFilters = z.object({
	userId: z.string().max(255).optional(),
	category: z.string().max(100).optional(),
	from: z.iso
		.datetime({ offset: true })
		.optional()
		.describe("Created at or after (ISO 8601)"),
	to: z.iso
		.datetime({ offset: true })
		.optional()
		.describe("Created before (ISO 8601)"),
});
export type NotificationFilters = z.output<typeof notificationFilters>;

export const listQuery = pageQuery.extend(notificationFilters.shape);

export const notificationParams = z.object({ notificationId: z.uuid() });
export const projectNotificationParams = projectParams.extend({
	notificationId: z.uuid(),
});

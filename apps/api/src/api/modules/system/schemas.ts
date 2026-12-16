import { z } from "zod";

const status = z
	.enum(["ok", "warn", "down"])
	.describe("ok: healthy · warn: working but needs a look · down: broken");

export const healthResponse = z.object({
	status: status.describe("The worst status of the parts below"),
	edition: z.enum(["hosted", "self-hosted"]),
	checkedAt: z.date(),
	api: z.object({
		status,
		instances: z
			.number()
			.int()
			.describe("API servers that sent a heartbeat recently"),
	}),
	database: z.object({
		status,
		latencyMs: z.number().nullable().describe("Round trip of `select 1`"),
		error: z.string().nullable(),
	}),
	worker: z.object({
		status: status.describe("down when no worker sent a heartbeat recently"),
		instances: z.number().int().describe("Workers alive right now"),
		lastSeenAt: z
			.date()
			.nullable()
			.describe("Latest heartbeat from any worker, alive or not"),
	}),
	queue: z.object({
		status: status.describe(
			"warn when the oldest ready job has waited over a minute",
		),
		queued: z.number().int().describe("Ready to run, waiting for a worker"),
		running: z.number().int().describe("Locked by a worker"),
		retrying: z
			.number()
			.int()
			.describe("Failed at least once, will be retried"),
		failed: z.number().int().describe("Out of attempts, will not run again"),
		oldestQueuedAt: z.date().nullable(),
		oldestQueuedSeconds: z
			.number()
			.nullable()
			.describe("How long the oldest ready job has waited"),
	}),
});

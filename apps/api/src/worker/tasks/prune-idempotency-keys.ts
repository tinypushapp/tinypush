import type { Task } from "graphile-worker";
import { db, schema } from "../../core/db/index.js";
import { idempotencyKeyExpired } from "../../core/idempotency.js";

/** Cron: deletes idempotency keys past their TTL. */
export const pruneIdempotencyKeys: Task = async (_payload, helpers) => {
	const deleted = await db
		.delete(schema.idempotencyKeys)
		.where(idempotencyKeyExpired)
		.returning({ key: schema.idempotencyKeys.key });
	if (deleted.length)
		helpers.logger.info(`pruned ${deleted.length} expired idempotency key(s)`);
};

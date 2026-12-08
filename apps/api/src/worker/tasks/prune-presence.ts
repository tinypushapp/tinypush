import type { Task } from "graphile-worker";
import { db, schema } from "../../core/db/index.js";
import { presenceIsStale } from "../../core/presence.js";

/** Cron: removes presence rows left behind by API instances that died. */
export const prunePresence: Task = async (_payload, helpers) => {
	const deleted = await db
		.delete(schema.presence)
		.where(presenceIsStale)
		.returning({ id: schema.presence.connectionId });
	if (deleted.length)
		helpers.logger.info(`pruned ${deleted.length} stale presence row(s)`);
};

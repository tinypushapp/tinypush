import type { Task } from "graphile-worker";
import { db, schema } from "../../core/db/index.js";
import { instanceIsStale } from "../../core/instances.js";

/** Cron: removes rows of API servers and workers that stopped without cleaning up. */
export const pruneInstances: Task = async (_payload, helpers) => {
	const deleted = await db
		.delete(schema.instances)
		.where(instanceIsStale)
		.returning({ id: schema.instances.id });
	if (deleted.length)
		helpers.logger.info(`pruned ${deleted.length} stale instance row(s)`);
};

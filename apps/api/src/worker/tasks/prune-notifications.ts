import { sql } from "drizzle-orm";
import type { Task } from "graphile-worker";
import { db } from "../../core/db/index.js";
import { PLAN_NAMES } from "../../core/db/schema.js";
import { uuidv7Floor } from "../../core/ids.js";
import { isHostedEdition, limitsForPlan } from "../../core/limits.js";

const PRUNE_BATCH_SIZE = 5_000;
const MAX_BATCHES_PER_PLAN = 50;

/**
 * Daily cron: deletes notifications past each hosted plan's retention window
 * in small batches so Postgres vacuum/WAL stays bounded. No-op in self-hosted mode.
 */
export const pruneNotifications: Task = async (_payload, helpers) => {
	if (!isHostedEdition()) return;

	let totalDeleted = 0;
	for (const plan of PLAN_NAMES) {
		const { retentionDays } = limitsForPlan(plan, "hosted");
		if (retentionDays === null) continue;

		const cutoff = new Date(Date.now() - retentionDays * 86_400_000);
		const cutoffId = uuidv7Floor(cutoff);

		for (let batch = 0; batch < MAX_BATCHES_PER_PLAN; batch++) {
			const deleted = (await db.execute(sql`
				with doomed as (
					select n.id
					from notifications n
					join organizations o on o.id = n.organization_id
					where o.plan = ${plan} and n.id < ${cutoffId}::uuid
					limit ${PRUNE_BATCH_SIZE}
				)
				delete from notifications n
				using doomed
				where n.id = doomed.id
				returning n.id
			`)) as unknown as { id: string }[];

			totalDeleted += deleted.length;
			if (deleted.length < PRUNE_BATCH_SIZE) break;
		}
	}

	if (totalDeleted > 0) {
		helpers.logger.info(`pruned ${totalDeleted} expired notification(s)`);
	}
};

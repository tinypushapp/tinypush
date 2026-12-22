import { sql } from "drizzle-orm";
import type { Task } from "graphile-worker";
import { db, schema } from "../../core/db/index.js";
import { isHostedEdition, ON_HOLD_GRACE_DAYS } from "../../core/limits.js";

/**
 * Cron: moves orgs to the free plan once a failed payment has gone unfixed for
 * the grace period. The subscription id is kept, so paying later restores it.
 */
export const expireOnHoldPlans: Task = async (_payload, helpers) => {
	if (!isHostedEdition()) return;
	const { organizations } = schema;
	const expired = await db
		.update(organizations)
		.set({ plan: "free", allowOverage: false, planUpdatedAt: sql`now()` })
		.where(
			sql`${organizations.plan} <> 'free' and ${organizations.billingOnHoldSince} < now() - make_interval(days => ${ON_HOLD_GRACE_DAYS}::int)`,
		)
		.returning({ id: organizations.id });
	if (expired.length)
		helpers.logger.info(`downgraded ${expired.length} unpaid org(s)`);
};

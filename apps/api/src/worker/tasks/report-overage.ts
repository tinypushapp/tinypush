import DodoPayments from "dodopayments";
import { and, eq, gt, isNotNull, sql } from "drizzle-orm";
import type { Task } from "graphile-worker";
import { config } from "../../core/config.js";
import { type Db, db, schema } from "../../core/db/index.js";
import { isOverageConfigured } from "../../core/limits.js";

/** Dodo accepts at most 1,000 events per request. */
const BATCH_SIZE = 1_000;

const { organizations, usageMonthly } = schema;

type UsageEvent = DodoPayments.UsageEvents.EventInput;
type Ingest = (events: UsageEvent[]) => Promise<unknown>;

/**
 * Reports overage that Dodo hasn't seen yet, as one event per org and month.
 *
 * Dodo ignores a repeated event id, so a retry must carry the same id *and*
 * the same units. The claim fixes both before the request: units sent while a
 * report is in flight wait for the next one. Returns the units reported.
 */
export async function reportPendingOverage(
	conn: Db,
	eventName: string,
	ingest: Ingest,
): Promise<number> {
	await conn
		.update(usageMonthly)
		.set({ overageClaimed: sql`${usageMonthly.overageUnits}` })
		.where(
			and(
				eq(usageMonthly.overageClaimed, usageMonthly.overageReported),
				gt(usageMonthly.overageUnits, usageMonthly.overageReported),
			),
		);

	const claims = await conn
		.select({
			organizationId: usageMonthly.organizationId,
			period: usageMonthly.period,
			claimed: usageMonthly.overageClaimed,
			reported: usageMonthly.overageReported,
			customerId: organizations.billingCustomerId,
		})
		.from(usageMonthly)
		.innerJoin(organizations, eq(organizations.id, usageMonthly.organizationId))
		.where(
			and(
				gt(usageMonthly.overageClaimed, usageMonthly.overageReported),
				isNotNull(organizations.billingCustomerId),
			),
		);

	const toEvent = (c: (typeof claims)[number]): UsageEvent => ({
		event_id: `${c.organizationId}:${c.period}:${c.reported}`,
		customer_id: c.customerId ?? "",
		event_name: eventName,
		// Dodo rejects timestamps over an hour old, so use the report time.
		timestamp: new Date().toISOString(),
		metadata: {
			organization_id: c.organizationId,
			period: c.period,
			units: c.claimed - c.reported,
		},
	});

	let units = 0;
	const report = async (batch: typeof claims) => {
		await ingest(batch.map(toEvent));
		for (const c of batch) {
			await conn
				.update(usageMonthly)
				.set({ overageReported: c.claimed })
				.where(
					and(
						eq(usageMonthly.organizationId, c.organizationId),
						eq(usageMonthly.period, c.period),
						eq(usageMonthly.overageReported, c.reported),
					),
				);
			units += c.claimed - c.reported;
		}
	};

	const failures: unknown[] = [];
	for (let i = 0; i < claims.length; i += BATCH_SIZE) {
		const batch = claims.slice(i, i + BATCH_SIZE);
		try {
			await report(batch);
		} catch (batchError) {
			// Only a rejected request can be one bad event; retry those singly so
			// it doesn't hold up everyone else's billing.
			const status = (batchError as { status?: number }).status;
			if (batch.length === 1 || (status !== 400 && status !== 422))
				throw batchError;
			for (const claim of batch) {
				await report([claim]).catch((e) => failures.push(e));
			}
		}
	}
	if (failures.length)
		throw new AggregateError(
			failures,
			`${failures.length} overage report(s) rejected`,
		);
	return units;
}

/** Cron: reports paid-plan overage to Dodo's usage meter. */
export const reportOverage: Task = async (_payload, helpers) => {
	const { dodoApiKey, dodoEnvironment, overageEventName } = config.billing;
	if (!isOverageConfigured() || !dodoApiKey || !overageEventName) return;

	const dodo = new DodoPayments({
		bearerToken: dodoApiKey,
		environment: dodoEnvironment,
	});
	const units = await reportPendingOverage(db, overageEventName, (events) =>
		dodo.usageEvents.ingest({ events }),
	);
	if (units) helpers.logger.info(`reported ${units} overage unit(s)`);
};

import DodoPayments from "dodopayments";
import { eq } from "drizzle-orm";
import type { Task } from "graphile-worker";
import { config } from "../../core/config.js";
import { db, schema } from "../../core/db/index.js";
import { jobs } from "../../core/jobs.js";
import { isHostedEdition } from "../../core/limits.js";

/**
 * Reports paid-plan overage notifications to Dodo Payments' usage meter
 * (`usageEvents.ingest`) so extra usage is billed at the end of the cycle.
 * Idempotent via `eventId`.
 */
export const reportOverage: Task = async (rawPayload, helpers) => {
	if (!isHostedEdition() || !config.billing.dodoApiKey) return;

	const { organizationId, units, eventId, timestamp } =
		jobs.report_overage.parse(rawPayload);

	const [org] = await db
		.select({ billingCustomerId: schema.organizations.billingCustomerId })
		.from(schema.organizations)
		.where(eq(schema.organizations.id, organizationId));

	if (!org?.billingCustomerId) {
		helpers.logger.warn(
			`skipping overage report for ${organizationId}: no billingCustomerId`,
		);
		return;
	}

	const dodo = new DodoPayments({
		bearerToken: config.billing.dodoApiKey,
		environment: config.billing.dodoEnvironment,
	});

	await dodo.usageEvents.ingest({
		events: [
			{
				event_id: eventId,
				customer_id: org.billingCustomerId,
				event_name: config.billing.overageEventName,
				timestamp,
				metadata: {
					organization_id: organizationId,
					units,
				},
			},
		],
	});
};

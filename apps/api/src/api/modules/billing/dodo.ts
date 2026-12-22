import DodoPayments from "dodopayments";
import type { UnwrapWebhookEvent } from "dodopayments/resources/webhooks/webhooks.js";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { config } from "../../../core/config.js";
import { type Db, db, schema } from "../../../core/db/index.js";
import type { PlanName } from "../../../core/db/schema.js";
import { forgetOrgPlan, isHostedEdition } from "../../../core/limits.js";
import { HttpError } from "../../http/errors.js";
import type { PaidPlan } from "./schemas.js";

let cachedClient: DodoPayments | undefined;

export function getDodoClient(): DodoPayments {
	if (!isHostedEdition() || !config.billing.dodoApiKey) {
		throw new HttpError(503, "billing_not_configured");
	}
	cachedClient ??= new DodoPayments({
		bearerToken: config.billing.dodoApiKey,
		environment: config.billing.dodoEnvironment,
		webhookKey: config.billing.dodoWebhookKey,
	});
	return cachedClient;
}

export function productIdForPlan(plan: PaidPlan): string {
	const id =
		plan === "pro"
			? config.billing.proProductId
			: config.billing.scaleProductId;
	if (!id) throw new HttpError(503, "billing_product_not_configured");
	return id;
}

export function planForProductId(
	productId: string,
	products: { pro?: string | undefined; scale?: string | undefined } = {
		pro: config.billing.proProductId,
		scale: config.billing.scaleProductId,
	},
): PaidPlan | null {
	if (products.pro && productId === products.pro) return "pro";
	if (products.scale && productId === products.scale) return "scale";
	return null;
}

type SubscriptionEvent = Extract<
	UnwrapWebhookEvent,
	{ type: `subscription.${string}` }
>;

const isSubscriptionEvent = (
	event: UnwrapWebhookEvent,
): event is SubscriptionEvent => event.type.startsWith("subscription.");

async function findOrganization(tx: Db, sub: SubscriptionEvent["data"]) {
	const { organizations } = schema;
	const fromMeta = z.uuid().safeParse(sub.metadata?.organization_id);
	const customerId = sub.customer?.customer_id;
	if (!fromMeta.success && !customerId) return undefined;

	const [org] = await tx
		.select({
			id: organizations.id,
			plan: organizations.plan,
			subscriptionId: organizations.billingSubscriptionId,
			eventAt: organizations.billingEventAt,
			onHoldSince: organizations.billingOnHoldSince,
		})
		.from(organizations)
		.where(
			fromMeta.success
				? eq(organizations.id, fromMeta.data)
				: eq(organizations.billingCustomerId, customerId ?? ""),
		)
		.for("update");
	return org;
}

type BillingOrg = NonNullable<Awaited<ReturnType<typeof findOrganization>>>;

/** What a subscription's status means for the org, or null to change nothing. */
function nextBillingState(
	org: BillingOrg,
	sub: SubscriptionEvent["data"],
	eventAt: Date,
	products?: { pro?: string; scale?: string },
): {
	plan: PlanName;
	billingSubscriptionId: string | null;
	billingOnHoldSince: Date | null;
} | null {
	switch (sub.status) {
		case "active":
		case "past_due": {
			// past_due: Dodo is still retrying and the customer keeps access.
			const plan = planForProductId(sub.product_id, products);
			if (!plan) return null;
			return {
				plan,
				billingSubscriptionId: sub.subscription_id,
				billingOnHoldSince: null,
			};
		}
		case "on_hold":
			// Keep the plan for now; expire_on_hold_plans ends it after the grace period.
			return {
				plan: org.plan,
				billingSubscriptionId: sub.subscription_id,
				billingOnHoldSince: org.onHoldSince ?? eventAt,
			};
		case "paused":
			return {
				plan: "free",
				billingSubscriptionId: sub.subscription_id,
				billingOnHoldSince: null,
			};
		case "cancelled":
		case "expired":
		case "failed":
			return {
				plan: "free",
				billingSubscriptionId: null,
				billingOnHoldSince: null,
			};
		default:
			return null;
	}
}

/**
 * Syncs a Dodo subscription into the org's plan. Webhooks can arrive late,
 * twice or out of order, so the plan comes from the subscription's status, not
 * the event type, and older events and other subscriptions are skipped.
 * Returns whether the event was applied.
 */
export async function applyDodoEvent(
	event: UnwrapWebhookEvent,
	conn: Db = db,
	products?: { pro?: string; scale?: string },
): Promise<boolean> {
	if (!isSubscriptionEvent(event)) return false;
	const sub = event.data;
	const eventAt = new Date(event.timestamp);

	const organizationId = await conn.transaction(async (txn) => {
		const tx = txn as unknown as Db;
		const org = await findOrganization(tx, sub);
		if (!org) return null;
		if (org.eventAt && eventAt < org.eventAt) return null;
		if (org.subscriptionId && org.subscriptionId !== sub.subscription_id) {
			console.warn(
				`ignoring ${event.type} for ${sub.subscription_id}: organization ${org.id} is on ${org.subscriptionId}`,
			);
			return null;
		}

		const next = nextBillingState(org, sub, eventAt, products);
		if (!next) return null;
		await tx
			.update(schema.organizations)
			.set({
				...next,
				billingEventAt: eventAt,
				...(next.plan === "free" ? { allowOverage: false } : {}),
				...(next.plan === org.plan ? {} : { planUpdatedAt: new Date() }),
				...(sub.customer?.customer_id
					? { billingCustomerId: sub.customer.customer_id }
					: {}),
			})
			.where(eq(schema.organizations.id, org.id));
		return org.id;
	});

	if (!organizationId) return false;
	forgetOrgPlan(organizationId);
	return true;
}

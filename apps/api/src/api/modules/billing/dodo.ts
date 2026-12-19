import DodoPayments from "dodopayments";
import type { UnwrapWebhookEvent } from "dodopayments/resources/webhooks/webhooks.js";
import { eq } from "drizzle-orm";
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

async function resolveOrganizationId(
	conn: Db,
	metadata: Record<string, unknown> | null | undefined,
	customerId: string | undefined,
): Promise<string | null> {
	const fromMeta = metadata?.organization_id;
	if (typeof fromMeta === "string" && fromMeta.length > 0) return fromMeta;
	if (!customerId) return null;

	const [org] = await conn
		.select({ id: schema.organizations.id })
		.from(schema.organizations)
		.where(eq(schema.organizations.billingCustomerId, customerId));
	return org?.id ?? null;
}

async function setOrgPlan(
	conn: Db,
	organizationId: string,
	plan: PlanName,
	customerId?: string,
) {
	await conn
		.update(schema.organizations)
		.set({
			plan,
			...(plan === "free" ? { allowOverage: false } : {}),
			planUpdatedAt: new Date(),
			...(customerId ? { billingCustomerId: customerId } : {}),
		})
		.where(eq(schema.organizations.id, organizationId));
	forgetOrgPlan(organizationId);
}

/**
 * Syncs Dodo subscription lifecycle events into `organizations.plan`.
 * Idempotent: safe to replay if Dodo retries a webhook delivery.
 */
export async function applyDodoEvent(
	event: UnwrapWebhookEvent,
	conn: Db = db,
	products?: { pro?: string; scale?: string },
): Promise<boolean> {
	switch (event.type) {
		case "subscription.active":
		case "subscription.renewed":
		case "subscription.updated": {
			const sub = event.data;
			const plan = planForProductId(sub.product_id, products);
			const orgId = await resolveOrganizationId(
				conn,
				sub.metadata,
				sub.customer?.customer_id,
			);
			if (!plan || !orgId) return false;
			await setOrgPlan(conn, orgId, plan, sub.customer?.customer_id);
			return true;
		}
		case "subscription.cancelled":
		case "subscription.expired":
		case "subscription.on_hold": {
			const sub = event.data;
			const orgId = await resolveOrganizationId(
				conn,
				sub.metadata,
				sub.customer?.customer_id,
			);
			if (!orgId) return false;
			await setOrgPlan(conn, orgId, "free", sub.customer?.customer_id);
			return true;
		}
		default:
			return false;
	}
}

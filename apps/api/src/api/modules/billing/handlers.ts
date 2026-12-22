import { eq } from "drizzle-orm";
import type { z } from "zod";
import { config } from "../../../core/config.js";
import { db, schema } from "../../../core/db/index.js";
import { isHostedEdition } from "../../../core/limits.js";
import { first, type UserAuth } from "../../http/auth-context.js";
import { HttpError } from "../../http/errors.js";
import { getDodoClient, productIdForPlan } from "./dodo.js";
import type { checkoutBody } from "./schemas.js";

const { organizations, users } = schema;

export async function createCheckoutSession({
	auth,
	body,
}: {
	auth: UserAuth;
	body: z.output<typeof checkoutBody>;
}) {
	const dodo = getDodoClient();
	const productId = productIdForPlan(body.plan);

	const [org, user] = await Promise.all([
		db
			.select({
				name: organizations.name,
				billingCustomerId: organizations.billingCustomerId,
				billingSubscriptionId: organizations.billingSubscriptionId,
			})
			.from(organizations)
			.where(eq(organizations.id, auth.organizationId))
			.then(first),
		db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, auth.userId))
			.then(first),
	]);

	// Checkout always starts a new subscription, which would bill twice.
	if (org.billingSubscriptionId) {
		throw new HttpError(409, "subscription_exists");
	}

	const session = await dodo.checkoutSessions.create({
		product_cart: [{ product_id: productId, quantity: 1 }],
		customer: org.billingCustomerId
			? { customer_id: org.billingCustomerId }
			: { email: user.email, name: org.name },
		metadata: { organization_id: auth.organizationId },
		return_url: `${config.appUrl}/settings?checkout=success`,
	});

	if (!session.checkout_url) {
		throw new HttpError(502, "checkout_url_missing");
	}
	return { url: session.checkout_url };
}

/**
 * Moves the existing subscription to another plan. The plan itself changes
 * when Dodo's webhook confirms the charge.
 */
export async function changePlan({
	auth,
	body,
}: {
	auth: UserAuth;
	body: z.output<typeof checkoutBody>;
}) {
	const dodo = getDodoClient();
	const org = await db
		.select({
			plan: organizations.plan,
			subscriptionId: organizations.billingSubscriptionId,
			onHoldSince: organizations.billingOnHoldSince,
		})
		.from(organizations)
		.where(eq(organizations.id, auth.organizationId))
		.then(first);

	if (!org.subscriptionId || org.plan === "free") {
		throw new HttpError(409, "no_active_subscription");
	}
	if (org.onHoldSince) throw new HttpError(409, "subscription_on_hold");
	if (org.plan === body.plan) throw new HttpError(409, "already_on_plan");

	await dodo.subscriptions.changePlan(org.subscriptionId, {
		product_id: productIdForPlan(body.plan),
		quantity: 1,
		proration_billing_mode: "prorated_immediately",
		on_payment_failure: "prevent_change",
	});
}

export async function createPortalSession({ auth }: { auth: UserAuth }) {
	const dodo = getDodoClient();
	const org = await db
		.select({ billingCustomerId: organizations.billingCustomerId })
		.from(organizations)
		.where(eq(organizations.id, auth.organizationId))
		.then(first);

	if (!org.billingCustomerId) {
		throw new HttpError(400, "no_billing_customer");
	}

	const session = await dodo.customers.customerPortal.create(
		org.billingCustomerId,
		{ return_url: `${config.appUrl}/settings` },
	);
	return { url: session.link };
}

export async function listBillingHistory({ auth }: { auth: UserAuth }) {
	if (!isHostedEdition() || !config.billing.dodoApiKey) {
		return { items: [] };
	}

	const org = await db
		.select({ billingCustomerId: organizations.billingCustomerId })
		.from(organizations)
		.where(eq(organizations.id, auth.organizationId))
		.then(first);

	if (!org.billingCustomerId) {
		return { items: [] };
	}

	const dodo = getDodoClient();
	const page = await dodo.payments.list({
		customer_id: org.billingCustomerId,
		page_size: 20,
	});

	return {
		items: page.items.map((p) => ({
			id: p.payment_id,
			createdAt: p.created_at,
			amount: p.total_amount,
			currency: p.currency,
			status: p.status ?? null,
			invoiceId: p.invoice_id ?? null,
			cardLastFour: p.card_last_four ?? null,
			cardNetwork: p.card_network ?? null,
		})),
	};
}

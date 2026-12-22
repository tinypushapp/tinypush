import type { UnwrapWebhookEvent } from "dodopayments/resources/webhooks/webhooks.js";
import { eq } from "drizzle-orm";
import type { Task } from "graphile-worker";
import { beforeEach, describe, expect, vi } from "vitest";

const products = { pro: "pdt_pro", scale: "pdt_scale" };
const dodoChangePlan = vi.hoisted(() => vi.fn(async () => ({})));

vi.mock("dodopayments", () => ({
	default: class {
		subscriptions = { changePlan: dodoChangePlan };
	},
}));

vi.mock("../src/core/config.js", async (importOriginal) => {
	const original =
		await importOriginal<typeof import("../src/core/config.js")>();
	return {
		config: {
			...original.config,
			edition: "hosted",
			billing: {
				dodoApiKey: "test_key",
				dodoWebhookKey: "whsec_test",
				dodoEnvironment: "test_mode",
				proProductId: "pdt_pro",
				scaleProductId: "pdt_scale",
				overageEventName: "notifications.overage",
			},
		},
	};
});

import { applyDodoEvent } from "../src/api/modules/billing/dodo.js";
import { type Db, dbContext, schema } from "../src/core/db/index.js";
import { uuidv7Floor } from "../src/core/ids.js";
import {
	currentPeriod,
	HOSTED_PLANS,
	recordAndCheckNotifications,
} from "../src/core/limits.js";
import { expireOnHoldPlans } from "../src/worker/tasks/expire-on-hold-plans.js";
import { pruneNotifications } from "../src/worker/tasks/prune-notifications.js";
import { reportPendingOverage } from "../src/worker/tasks/report-overage.js";
import { test } from "./helpers/db.js";
import { signup } from "./helpers/fixtures.js";

const { organizations, usageMonthly } = schema;
const PRO_LIMIT = HOSTED_PLANS.pro.monthlyNotifications ?? 0;
const DAY = 86_400_000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY);

type OrgValues = Partial<typeof organizations.$inferInsert>;

async function seedOrg(tx: Db, values: OrgValues = {}) {
	const [org] = await tx
		.insert(organizations)
		.values({ name: "Billing", ...values })
		.returning();
	if (!org) throw new Error("seed failed");
	return org.id;
}

async function getOrg(tx: Db, id: string) {
	const [org] = await tx
		.select()
		.from(organizations)
		.where(eq(organizations.id, id));
	if (!org) throw new Error("org missing");
	return org;
}

function subEvent(
	organizationId: string,
	status: string,
	{
		type = "subscription.updated",
		product = products.pro,
		subscription = "sub_1",
		at = "2026-12-18T12:00:00Z",
		metadata = { organization_id: organizationId } as Record<string, string>,
		customer = "cus_1",
	} = {},
) {
	return {
		type,
		business_id: "biz_1",
		timestamp: at,
		data: {
			status,
			subscription_id: subscription,
			product_id: product,
			metadata,
			customer: { customer_id: customer },
		},
	} as unknown as UnwrapWebhookEvent;
}

const runTask = (task: Task, tx: Db) =>
	dbContext.run(tx, async () => {
		await task({}, { logger: { info: () => {} } } as never);
	});

describe("Dodo webhooks", () => {
	test("activates the plan and records the subscription", async ({ tx }) => {
		const id = await seedOrg(tx);
		const applied = await applyDodoEvent(
			subEvent(id, "active", { product: products.scale }),
			tx,
			products,
		);
		expect(applied).toBe(true);
		expect(await getOrg(tx, id)).toMatchObject({
			plan: "scale",
			billingCustomerId: "cus_1",
			billingSubscriptionId: "sub_1",
		});
	});

	test("finds the org by customer when metadata is unusable", async ({
		tx,
	}) => {
		const id = await seedOrg(tx, { billingCustomerId: "cus_lookup" });
		await applyDodoEvent(
			subEvent(id, "active", {
				metadata: { organization_id: "not-a-uuid" },
				customer: "cus_lookup",
			}),
			tx,
			products,
		);
		expect((await getOrg(tx, id)).plan).toBe("pro");
	});

	test("ignores an older event that arrives after a cancellation", async ({
		tx,
	}) => {
		const id = await seedOrg(tx);
		await applyDodoEvent(subEvent(id, "active"), tx, products);
		await applyDodoEvent(
			subEvent(id, "cancelled", { at: "2026-12-19T12:00:00Z" }),
			tx,
			products,
		);
		const late = await applyDodoEvent(
			subEvent(id, "active", { at: "2026-12-18T13:00:00Z" }),
			tx,
			products,
		);
		expect(late).toBe(false);
		expect(await getOrg(tx, id)).toMatchObject({
			plan: "free",
			billingSubscriptionId: null,
		});
	});

	test("uses the subscription status, not the event type", async ({ tx }) => {
		const id = await seedOrg(tx);
		await applyDodoEvent(
			subEvent(id, "cancelled", { type: "subscription.updated" }),
			tx,
			products,
		);
		expect((await getOrg(tx, id)).plan).toBe("free");
	});

	test("ignores events for a subscription the org isn't on", async ({ tx }) => {
		const id = await seedOrg(tx);
		await applyDodoEvent(
			subEvent(id, "active", { product: products.scale }),
			tx,
			products,
		);
		const applied = await applyDodoEvent(
			subEvent(id, "cancelled", {
				subscription: "sub_other",
				at: "2026-12-19T12:00:00Z",
			}),
			tx,
			products,
		);
		expect(applied).toBe(false);
		expect((await getOrg(tx, id)).plan).toBe("scale");
	});

	test("keeps the plan on hold, then downgrades after the grace period", async ({
		tx,
	}) => {
		const recent = await seedOrg(tx);
		const lapsed = await seedOrg(tx);
		for (const id of [recent, lapsed])
			await applyDodoEvent(
				subEvent(id, "active", { at: daysAgo(30).toISOString() }),
				tx,
				products,
			);
		await applyDodoEvent(
			subEvent(recent, "on_hold", { at: daysAgo(2).toISOString() }),
			tx,
			products,
		);
		await applyDodoEvent(
			subEvent(lapsed, "on_hold", { at: daysAgo(8).toISOString() }),
			tx,
			products,
		);
		expect((await getOrg(tx, lapsed)).plan).toBe("pro");

		await runTask(expireOnHoldPlans, tx);
		expect((await getOrg(tx, recent)).plan).toBe("pro");
		expect((await getOrg(tx, lapsed)).plan).toBe("free");

		// Paying the overdue invoice restores the plan.
		await applyDodoEvent(
			subEvent(lapsed, "active", { at: new Date().toISOString() }),
			tx,
			products,
		);
		expect(await getOrg(tx, lapsed)).toMatchObject({
			plan: "pro",
			billingOnHoldSince: null,
		});
	});
});

describe("checkout and plan changes", () => {
	beforeEach(() => {
		dodoChangePlan.mockClear();
	});

	test("rejects a second checkout and moves the subscription instead", async ({
		app,
		tx,
	}) => {
		const { user, as } = await signup(app);
		const before = await as
			.post("/v1/billing/change-plan")
			.send({ plan: "scale" });
		expect(before.body.error).toBe("no_active_subscription");

		await tx
			.update(organizations)
			.set({ plan: "pro", billingSubscriptionId: "sub_http" })
			.where(eq(organizations.id, user.organizationId));

		const checkout = await as
			.post("/v1/billing/checkout")
			.send({ plan: "scale" });
		expect(checkout.status).toBe(409);
		expect(checkout.body.error).toBe("subscription_exists");

		const change = await as
			.post("/v1/billing/change-plan")
			.send({ plan: "scale" });
		expect(change.status).toBe(204);
		expect(dodoChangePlan).toHaveBeenCalledWith(
			"sub_http",
			expect.objectContaining({
				product_id: "pdt_scale",
				on_payment_failure: "prevent_change",
			}),
		);
	});

	test("shows usage without exposing billing ids", async ({ app }) => {
		const { as } = await signup(app);
		const { body } = await as.get("/v1/organization");
		expect(body).not.toHaveProperty("billingCustomerId");
		expect(body.usage).toMatchObject({
			plan: "free",
			monthlyNotificationLimit: 25_000,
			overageAvailable: true,
			hasSubscription: false,
		});
	});
});

describe("overage", () => {
	async function overageOrg(tx: Db, sent: number) {
		const id = await seedOrg(tx, {
			plan: "pro",
			allowOverage: true,
			billingCustomerId: "cus_overage",
		});
		await tx.insert(usageMonthly).values({
			organizationId: id,
			period: currentPeriod(),
			notificationsSent: sent,
		});
		return id;
	}
	const usage = async (tx: Db, id: string) =>
		(
			await tx
				.select()
				.from(usageMonthly)
				.where(eq(usageMonthly.organizationId, id))
		)[0];

	test("counts only the units past the quota", async ({ tx }) => {
		const id = await overageOrg(tx, PRO_LIMIT - 10);
		await recordAndCheckNotifications(tx, id, 5);
		expect((await usage(tx, id))?.overageUnits).toBe(0);
		await recordAndCheckNotifications(tx, id, 15);
		expect((await usage(tx, id))?.overageUnits).toBe(10);
		await recordAndCheckNotifications(tx, id, 7);
		expect((await usage(tx, id))?.overageUnits).toBe(17);
	});

	test("retries a failed report with the same id and units", async ({ tx }) => {
		const id = await overageOrg(tx, PRO_LIMIT);
		await recordAndCheckNotifications(tx, id, 10);

		const sent: { id: string; units: unknown }[] = [];
		let isDown = true;
		const report = () =>
			reportPendingOverage(tx, "notifications.overage", async (events) => {
				for (const e of events)
					if (e.metadata?.organization_id === id)
						sent.push({ id: e.event_id, units: e.metadata.units });
				if (isDown) throw new Error("timeout");
			});

		await expect(report()).rejects.toThrow("timeout");
		await recordAndCheckNotifications(tx, id, 5);
		isDown = false;
		await report(); // same event again
		await report(); // the 5 sent meanwhile
		await report(); // nothing left

		const event = (reported: number) => `${id}:${currentPeriod()}:${reported}`;
		expect(sent).toEqual([
			{ id: event(0), units: 10 },
			{ id: event(0), units: 10 },
			{ id: event(10), units: 5 },
		]);
	});

	test("one rejected event doesn't block the other orgs", async ({ tx }) => {
		const good = await overageOrg(tx, PRO_LIMIT);
		const bad = await overageOrg(tx, PRO_LIMIT);
		await recordAndCheckNotifications(tx, good, 1);
		await recordAndCheckNotifications(tx, bad, 1);
		await expect(
			reportPendingOverage(tx, "notifications.overage", async (events) => {
				if (events.some((e) => e.metadata?.organization_id === bad))
					throw Object.assign(new Error("bad event"), { status: 400 });
			}),
		).rejects.toThrow("1 overage report(s) rejected");
		expect((await usage(tx, good))?.overageReported).toBe(1);
		expect((await usage(tx, bad))?.overageReported).toBe(0);
	});
});

describe("retention", () => {
	test("skips preview orgs and recent plan changes", async ({ tx }) => {
		const seedOld = async (values: OrgValues) => {
			const organizationId = await seedOrg(tx, values);
			const [project] = await tx
				.insert(schema.projects)
				.values({ organizationId, name: "Retention" })
				.returning();
			if (!project) throw new Error("seed failed");
			await tx.insert(schema.notifications).values({
				id: uuidv7Floor(daysAgo(30)),
				organizationId,
				projectId: project.id,
				userId: "u1",
				payload: {},
			});
			return organizationId;
		};
		const remaining = async (id: string) =>
			(
				await tx
					.select()
					.from(schema.notifications)
					.where(eq(schema.notifications.organizationId, id))
			).length;

		const free = await seedOld({});
		await new Promise((r) => setTimeout(r, 2)); // distinct ids
		const preview = await seedOld({ previewUntil: daysAgo(-5) });
		await new Promise((r) => setTimeout(r, 2));
		const lapsed = await seedOld({ planUpdatedAt: daysAgo(1) });

		await runTask(pruneNotifications, tx);
		expect(await remaining(free)).toBe(0);
		expect(await remaining(preview)).toBe(1);
		expect(await remaining(lapsed)).toBe(1);
	});
});

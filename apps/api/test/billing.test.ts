import type { UnwrapWebhookEvent } from "dodopayments/resources/webhooks/webhooks.js";
import { describe, expect, it, vi } from "vitest";

vi.mock("../src/core/config.js", () => ({
	config: {
		edition: "hosted",
		billing: {
			dodoApiKey: "test_key",
			dodoWebhookKey: "whsec_test",
			dodoEnvironment: "test_mode",
			proProductId: "pdt_pro",
			scaleProductId: "pdt_scale",
		},
	},
}));

vi.mock("../src/core/db/index.js", () => ({
	db: {},
	schema: {
		organizations: {
			id: "id",
			plan: "plan",
			billingCustomerId: "billing_customer_id",
			planUpdatedAt: "plan_updated_at",
		},
	},
}));

import { applyDodoEvent, planForProductId } from "../src/api/modules/billing/dodo.js";

function fakeDb(lookupOrgId?: string) {
	const setCalls: Record<string, unknown>[] = [];
	const updateChain = {
		set: vi.fn((vals: Record<string, unknown>) => {
			setCalls.push(vals);
			return updateChain;
		}),
		where: vi.fn(async () => []),
	};
	const selectChain = {
		from: vi.fn().mockReturnThis(),
		where: vi.fn(async () => (lookupOrgId ? [{ id: lookupOrgId }] : [])),
	};
	return {
		conn: {
			update: vi.fn(() => updateChain),
			select: vi.fn(() => selectChain),
		},
		setCalls,
	};
}

function subEvent(
	type:
		| "subscription.active"
		| "subscription.cancelled"
		| "subscription.expired",
	overrides: {
		product_id?: string;
		metadata?: Record<string, string>;
		customer_id?: string;
	} = {},
) {
	return {
		type,
		business_id: "biz_1",
		timestamp: "2026-12-18T12:00:00Z",
		data: {
			product_id: overrides.product_id ?? "pdt_pro",
			metadata: overrides.metadata ?? { organization_id: "org-1" },
			customer: { customer_id: overrides.customer_id ?? "cus_123" },
		},
	} as unknown as UnwrapWebhookEvent;
}

describe("Dodo Payments webhook handling", () => {
	it("maps product IDs to paid plans", () => {
		expect(planForProductId("pdt_pro")).toBe("pro");
		expect(planForProductId("pdt_scale")).toBe("scale");
		expect(planForProductId("pdt_unknown")).toBeNull();
	});

	it("upgrades organization on subscription.active", async () => {
		const { conn, setCalls } = fakeDb();
		const applied = await applyDodoEvent(
			subEvent("subscription.active", { product_id: "pdt_scale" }),
			conn as never,
		);
		expect(applied).toBe(true);
		expect(setCalls[0]).toMatchObject({
			plan: "scale",
			billingCustomerId: "cus_123",
		});
	});

	it("falls back to billingCustomerId lookup when metadata is missing", async () => {
		const { conn, setCalls } = fakeDb("org-from-cus");
		const applied = await applyDodoEvent(
			subEvent("subscription.active", {
				product_id: "pdt_pro",
				metadata: {},
				customer_id: "cus_999",
			}),
			conn as never,
		);
		expect(applied).toBe(true);
		expect(setCalls[0]).toMatchObject({
			plan: "pro",
			billingCustomerId: "cus_999",
		});
	});

	it("downgrades organization to free on subscription.cancelled or expired", async () => {
		const { conn, setCalls } = fakeDb();
		const cancelled = await applyDodoEvent(
			subEvent("subscription.cancelled"),
			conn as never,
		);
		const expired = await applyDodoEvent(
			subEvent("subscription.expired"),
			conn as never,
		);
		expect(cancelled).toBe(true);
		expect(expired).toBe(true);
		expect(setCalls[0]).toMatchObject({ plan: "free" });
		expect(setCalls[1]).toMatchObject({ plan: "free" });
	});
});

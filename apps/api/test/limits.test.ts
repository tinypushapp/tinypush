import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/core/config.js", () => ({
	config: { edition: "hosted", billing: {} },
}));

vi.mock("../src/core/db/index.js", () => ({
	db: {},
	schema: {
		organizations: { id: "id", plan: "plan", previewUntil: "preview_until" },
		projects: { organizationId: "organization_id" },
		usageMonthly: {
			organizationId: "organization_id",
			period: "period",
			notificationsSent: "notifications_sent",
		},
	},
}));

import {
	assertCanCreateProject,
	assertNotOverLimit,
	currentPeriod,
	forgetOrgPlan,
	HOSTED_PLANS,
	isHostedEdition,
	limitsForOrg,
	PREVIEW_LIMITS,
	recordAndCheckNotifications,
	UNLIMITED_LIMITS,
} from "../src/core/limits.js";

function mockDbWithPlan(
	plan: "free" | "pro" | "scale",
	extra?: {
		projectCount?: number;
		newMonthlyCount?: number;
		conflictRejected?: boolean;
	},
) {
	const selectChain = {
		from: vi.fn().mockReturnThis(),
		where: vi.fn(async () => {
			if (extra?.projectCount !== undefined) {
				return [{ plan, total: extra.projectCount }];
			}
			return [{ plan }];
		}),
	};
	const insertChain = {
		values: vi.fn().mockReturnThis(),
		onConflictDoUpdate: vi.fn().mockReturnThis(),
		returning: vi.fn(async () =>
			extra?.conflictRejected
				? []
				: [{ notificationsSent: extra?.newMonthlyCount ?? 1 }],
		),
	};
	return {
		select: vi.fn(() => selectChain),
		insert: vi.fn(() => insertChain),
	};
}

describe("usage tracking and hosted limits", () => {
	beforeEach(() => {
		forgetOrgPlan("org-1");
	});

	it("returns UNLIMITED_LIMITS for self-hosted regardless of plan", () => {
		expect(isHostedEdition("self-hosted")).toBe(false);
		expect(
			limitsForOrg({ plan: "free", previewUntil: null }, "self-hosted"),
		).toEqual(UNLIMITED_LIMITS);
		expect(
			limitsForOrg({ plan: "pro", previewUntil: null }, "self-hosted"),
		).toEqual(UNLIMITED_LIMITS);
	});

	it("returns tier limits for hosted edition", () => {
		expect(isHostedEdition("hosted")).toBe(true);
		expect(
			limitsForOrg({ plan: "free", previewUntil: null }, "hosted"),
		).toEqual(HOSTED_PLANS.free);
		expect(limitsForOrg({ plan: "pro", previewUntil: null }, "hosted")).toEqual(
			HOSTED_PLANS.pro,
		);
		expect(
			limitsForOrg({ plan: "scale", previewUntil: null }, "hosted"),
		).toEqual(HOSTED_PLANS.scale);
	});

	it("keeps early-preview limits for free orgs until the notice period ends", () => {
		const future = new Date(Date.now() + 60_000);
		const past = new Date(Date.now() - 60_000);
		const free = (previewUntil: Date) =>
			limitsForOrg({ plan: "free", previewUntil }, "hosted");
		expect(free(future)).toEqual(PREVIEW_LIMITS);
		expect(free(past)).toEqual(HOSTED_PLANS.free);
		expect(
			limitsForOrg({ plan: "pro", previewUntil: future }, "hosted"),
		).toEqual(HOSTED_PLANS.pro);
	});

	it("formats currentPeriod as UTC YYYY-MM", () => {
		expect(currentPeriod(new Date("2026-12-18T12:00:00Z"))).toBe("2026-12");
	});

	it("no-ops all enforcement in self-hosted mode without touching db", async () => {
		const fakeDb = { select: vi.fn(), insert: vi.fn() };
		await assertNotOverLimit(fakeDb as never, "org-1", 100_000, "self-hosted");
		await recordAndCheckNotifications(
			fakeDb as never,
			"org-1",
			100_000,
			"self-hosted",
		);
		await assertCanCreateProject("org-1", fakeDb as never, "self-hosted");
		expect(fakeDb.select).not.toHaveBeenCalled();
		expect(fakeDb.insert).not.toHaveBeenCalled();
	});

	it("uses conditional setWhere upsert and throws 429 when limit is exceeded", async () => {
		const fakeDb = mockDbWithPlan("free", { conflictRejected: true });
		await expect(
			recordAndCheckNotifications(
				fakeDb as never,
				"org-free-cap",
				10,
				"hosted",
			),
		).rejects.toMatchObject({
			status: 429,
			message: "monthly_notification_limit_exceeded",
		});
		const upsertCall = fakeDb.insert.mock.results[0]?.value.onConflictDoUpdate
			.mock.calls[0]?.[0] as { setWhere?: unknown };
		expect(upsertCall?.setWhere).toBeDefined();
	});

	it("rejects first-send batches larger than the monthly limit without inserting", async () => {
		const fakeDb = mockDbWithPlan("free");
		await expect(
			recordAndCheckNotifications(
				fakeDb as never,
				"org-free-huge-batch",
				(HOSTED_PLANS.free.monthlyNotifications ?? 0) + 1,
				"hosted",
			),
		).rejects.toMatchObject({
			status: 429,
			message: "monthly_notification_limit_exceeded",
		});
		expect(fakeDb.insert).not.toHaveBeenCalled();
	});

	it("caches over-limit flag when a single notification is rejected and clears on forgetOrgPlan", async () => {
		const orgId = "org-free-exhausted";
		forgetOrgPlan(orgId);
		const fakeDb = mockDbWithPlan("free", { conflictRejected: true });
		await expect(
			recordAndCheckNotifications(fakeDb as never, orgId, 1, "hosted"),
		).rejects.toMatchObject({
			status: 429,
			message: "monthly_notification_limit_exceeded",
		});

		const untouchedDb = { select: vi.fn(), insert: vi.fn() };
		await expect(
			assertNotOverLimit(untouchedDb as never, orgId, 1, "hosted"),
		).rejects.toMatchObject({
			status: 429,
			message: "monthly_notification_limit_exceeded",
		});
		expect(untouchedDb.select).not.toHaveBeenCalled();

		forgetOrgPlan(orgId);
		const afterUpgradeDb = mockDbWithPlan("pro");
		await expect(
			assertNotOverLimit(afterUpgradeDb as never, orgId, 1, "hosted"),
		).resolves.toBeUndefined();
	});

	it("allows sends within the monthly quota", async () => {
		const fakeDb = mockDbWithPlan("pro", { newMonthlyCount: 100 });
		await expect(
			recordAndCheckNotifications(fakeDb as never, "org-pro-ok", 10, "hosted"),
		).resolves.toBeUndefined();
	});

	it("throws 403 when project count reaches hosted plan maxProjects", async () => {
		const fakeDb = mockDbWithPlan("free", { projectCount: 2 });
		await expect(
			assertCanCreateProject("org-projects-cap", fakeDb as never, "hosted"),
		).rejects.toMatchObject({
			status: 403,
			message: "project_limit_exceeded",
		});
	});
});

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/core/config.js", () => ({
	config: { edition: "hosted" },
}));

vi.mock("../src/core/db/index.js", () => ({
	db: {},
	schema: {
		organizations: { id: "id", plan: "plan", allowOverage: "allow_overage" },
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
	assertCanOpenSse,
	currentPeriod,
	forgetOrgPlan,
	HOSTED_PLANS,
	isHostedEdition,
	limitsForPlan,
	recordAndCheckNotifications,
	UNLIMITED_LIMITS,
} from "../src/core/limits.js";
import { RealtimeHub } from "../src/realtime/hub.js";
import type { SseConnection } from "../src/realtime/sse.js";

function mockDbWithPlan(
	plan: "free" | "pro" | "scale",
	extra?: {
		allowOverage?: boolean;
		projectCount?: number;
		newMonthlyCount?: number;
	},
) {
	const selectChain = {
		from: vi.fn().mockReturnThis(),
		where: vi.fn(async () => {
			if (extra?.projectCount !== undefined) {
				return [
					{
						plan,
						allowOverage: extra?.allowOverage ?? false,
						total: extra.projectCount,
					},
				];
			}
			return [{ plan, allowOverage: extra?.allowOverage ?? false }];
		}),
	};
	const insertChain = {
		values: vi.fn().mockReturnThis(),
		onConflictDoUpdate: vi.fn().mockReturnThis(),
		returning: vi.fn(async () => [
			{ notificationsSent: extra?.newMonthlyCount ?? 1 },
		]),
	};
	return {
		select: vi.fn(() => selectChain),
		insert: vi.fn(() => insertChain),
	};
}

describe("pluggable limits (hosted vs self-hosted)", () => {
	beforeEach(() => {
		forgetOrgPlan("org-1");
	});

	it("returns UNLIMITED_LIMITS for self-hosted regardless of plan", () => {
		expect(isHostedEdition("self-hosted")).toBe(false);
		expect(limitsForPlan("free", "self-hosted")).toEqual(UNLIMITED_LIMITS);
		expect(limitsForPlan("pro", "self-hosted")).toEqual(UNLIMITED_LIMITS);
	});

	it("returns tier limits for hosted edition", () => {
		expect(isHostedEdition("hosted")).toBe(true);
		expect(limitsForPlan("free", "hosted")).toEqual(HOSTED_PLANS.free);
		expect(limitsForPlan("pro", "hosted")).toEqual(HOSTED_PLANS.pro);
		expect(limitsForPlan("scale", "hosted")).toEqual(HOSTED_PLANS.scale);
	});

	it("formats currentPeriod as UTC YYYY-MM", () => {
		expect(currentPeriod(new Date("2026-12-18T12:00:00Z"))).toBe("2026-12");
	});

	it("no-ops all enforcement in self-hosted mode without touching db", async () => {
		const fakeDb = { select: vi.fn(), insert: vi.fn() };
		await recordAndCheckNotifications(fakeDb as never, "org-1", 100_000, "self-hosted");
		await assertCanCreateProject("org-1", fakeDb as never, "self-hosted");
		await assertCanOpenSse("org-1", 999_999, "self-hosted");
		expect(fakeDb.select).not.toHaveBeenCalled();
		expect(fakeDb.insert).not.toHaveBeenCalled();
	});

	it("throws 429 when monthly notifications exceed hosted plan limit", async () => {
		const fakeDb = mockDbWithPlan("free", { newMonthlyCount: 25_001 });
		await expect(
			recordAndCheckNotifications(fakeDb as never, "org-free-cap", 10, "hosted"),
		).rejects.toMatchObject({
			status: 429,
			message: "monthly_notification_limit_exceeded",
		});
	});

	it("allows paid overage when allowOverage is true and returns overageUnits", async () => {
		const fakeDb = mockDbWithPlan("pro", {
			allowOverage: true,
			newMonthlyCount: 250_015,
		});
		const result = await recordAndCheckNotifications(
			fakeDb as never,
			"org-pro-overage",
			25,
			"hosted",
		);
		expect(result).toEqual({ overageUnits: 15 });
	});

	it("caps pro plan at 429 when allowOverage is false", async () => {
		const fakeDb = mockDbWithPlan("pro", {
			allowOverage: false,
			newMonthlyCount: 250_001,
		});
		await expect(
			recordAndCheckNotifications(fakeDb as never, "org-pro-cap", 1, "hosted"),
		).rejects.toMatchObject({
			status: 429,
			message: "monthly_notification_limit_exceeded",
		});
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

	it("tracks per-org SSE connections in RealtimeHub", () => {
		const hub = new RealtimeHub({
			notifications: async () => [],
			counts: async () => ({}),
			broadcastItems: async () => new Map(),
			countsByUser: async () => new Map(),
		});

		const closers: (() => void)[] = [];
		const makeConn = (): SseConnection => {
			let onClose = () => {};
			closers.push(() => onClose());
			return {
				send: () => {},
				close: () => onClose(),
				onClose: (fn) => {
					onClose = fn;
				},
			};
		};

		hub.add({ organizationId: "org-1", projectId: "p1", userId: "u1" }, makeConn());
		hub.add({ organizationId: "org-1", projectId: "p2", userId: "u2" }, makeConn());
		hub.add({ organizationId: "org-2", projectId: "p3", userId: "u1" }, makeConn());

		expect(hub.connectionsForOrg("org-1")).toBe(2);
		expect(hub.connectionsForOrg("org-2")).toBe(1);

		closers[0]?.();
		expect(hub.connectionsForOrg("org-1")).toBe(1);
		closers[1]?.();
		expect(hub.connectionsForOrg("org-1")).toBe(0);
	});
});

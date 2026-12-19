import { count, eq, sql } from "drizzle-orm";
import { TtlCache } from "./cache.js";

export class LimitExceededError extends Error {
	constructor(
		public readonly status: 403 | 429,
		message: string,
	) {
		super(message);
	}
}
import { config } from "./config.js";
import { type Db, db, schema } from "./db/index.js";
import type { PlanName } from "./db/schema.js";

export type Edition = typeof config.edition;

export interface PlanLimits {
	monthlyNotifications: number | null;
	maxConcurrentSse: number | null;
	maxProjects: number | null;
	maxTeamMembers: number | null;
	retentionDays: number | null;
}

export const HOSTED_PLANS: Record<PlanName, PlanLimits> = {
	free: {
		monthlyNotifications: 25_000,
		maxConcurrentSse: 250,
		maxProjects: 2,
		maxTeamMembers: 1,
		retentionDays: 14,
	},
	pro: {
		monthlyNotifications: 250_000,
		maxConcurrentSse: 2_500,
		maxProjects: 10,
		maxTeamMembers: 5,
		retentionDays: 90,
	},
	scale: {
		monthlyNotifications: 1_000_000,
		maxConcurrentSse: 10_000,
		maxProjects: null,
		maxTeamMembers: null,
		retentionDays: 365,
	},
};

export const UNLIMITED_LIMITS: PlanLimits = {
	monthlyNotifications: null,
	maxConcurrentSse: null,
	maxProjects: null,
	maxTeamMembers: null,
	retentionDays: null,
};

export const isHostedEdition = (edition: Edition = config.edition) =>
	edition === "hosted";

export const currentPeriod = (now = new Date()) =>
	now.toISOString().slice(0, 7);

export function limitsForPlan(
	plan: PlanName,
	edition: Edition = config.edition,
): PlanLimits {
	if (!isHostedEdition(edition)) return UNLIMITED_LIMITS;
	return HOSTED_PLANS[plan];
}

export interface OrgBillingState {
	plan: PlanName;
	allowOverage: boolean;
}

const planCache = new TtlCache<OrgBillingState>(30_000);
export const forgetOrgPlan = (organizationId: string) =>
	planCache.delete(organizationId);

export async function getOrgBillingState(
	organizationId: string,
	conn: Db = db,
): Promise<OrgBillingState> {
	return planCache.wrap(organizationId, async () => {
		const [row] = await conn
			.select({
				plan: schema.organizations.plan,
				allowOverage: schema.organizations.allowOverage,
			})
			.from(schema.organizations)
			.where(eq(schema.organizations.id, organizationId));
		return {
			plan: row?.plan ?? "free",
			allowOverage: row?.allowOverage ?? false,
		};
	});
}

export async function getOrgPlan(
	organizationId: string,
	conn: Db = db,
): Promise<PlanName> {
	return (await getOrgBillingState(organizationId, conn)).plan;
}

/**
 * Atomically increments monthly notification usage inside the caller's
 * transaction.
 * - Free plans and paid plans with `allowOverage = false` throw 429 when
 *   exceeding the included quota (rolling back the transaction).
 * - Paid plans with `allowOverage = true` allow delivery and return the
 *   number of overage units to report to Dodo's meter.
 * - No-op in self-hosted mode.
 */
export async function recordAndCheckNotifications(
	tx: Db,
	organizationId: string,
	amount: number,
	edition: Edition = config.edition,
): Promise<{ overageUnits: number }> {
	if (!isHostedEdition(edition) || amount <= 0) return { overageUnits: 0 };

	const { plan, allowOverage } = await getOrgBillingState(organizationId, tx);
	const limit = limitsForPlan(plan, edition).monthlyNotifications;
	if (limit === null) return { overageUnits: 0 };

	const period = currentPeriod();
	const [row] = await tx
		.insert(schema.usageMonthly)
		.values({
			organizationId,
			period,
			notificationsSent: amount,
		})
		.onConflictDoUpdate({
			target: [schema.usageMonthly.organizationId, schema.usageMonthly.period],
			set: {
				notificationsSent: sql`${schema.usageMonthly.notificationsSent} + ${amount}`,
				updatedAt: sql`now()`,
			},
		})
		.returning({ notificationsSent: schema.usageMonthly.notificationsSent });

	const total = row?.notificationsSent ?? 0;
	if (total > limit) {
		if (plan === "free" || !allowOverage) {
			throw new LimitExceededError(429, "monthly_notification_limit_exceeded");
		}
		return { overageUnits: Math.min(amount, total - limit) };
	}
	return { overageUnits: 0 };
}

/** Enforces per-plan project limit. No-op in self-hosted mode. */
export async function assertCanCreateProject(
	organizationId: string,
	conn: Db = db,
	edition: Edition = config.edition,
): Promise<void> {
	if (!isHostedEdition(edition)) return;

	const plan = await getOrgPlan(organizationId, conn);
	const maxProjects = limitsForPlan(plan, edition).maxProjects;
	if (maxProjects === null) return;

	const [row] = await conn
		.select({ total: count() })
		.from(schema.projects)
		.where(eq(schema.projects.organizationId, organizationId));

	if ((row?.total ?? 0) >= maxProjects) {
		throw new LimitExceededError(403, "project_limit_exceeded");
	}
}

/** Enforces per-plan concurrent SSE connection limit. No-op in self-hosted mode. */
export async function assertCanOpenSse(
	organizationId: string,
	activeForOrg: number,
	edition: Edition = config.edition,
): Promise<void> {
	if (!isHostedEdition(edition)) return;

	const plan = await getOrgPlan(organizationId);
	const maxSse = limitsForPlan(plan, edition).maxConcurrentSse;
	if (maxSse !== null && activeForOrg >= maxSse) {
		throw new LimitExceededError(429, "sse_connection_limit_exceeded");
	}
}

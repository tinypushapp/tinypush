import { count, eq, sql } from "drizzle-orm";
import { TtlCache } from "./cache.js";
import { config } from "./config.js";
import { type Db, db, schema } from "./db/index.js";
import type { PlanName } from "./db/schema.js";

export class LimitExceededError extends Error {
	constructor(
		public readonly status: 403 | 429,
		message: string,
	) {
		super(message);
	}
}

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

/** What hosted orgs were promised during the free early preview. */
export const PREVIEW_LIMITS: PlanLimits = {
	monthlyNotifications: 100_000,
	maxConcurrentSse: null,
	maxProjects: 10,
	maxTeamMembers: null,
	retentionDays: null,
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

/** Days a paid plan is kept after a failed payment puts it on hold. */
export const ON_HOLD_GRACE_DAYS = 7;
/** Days after a plan change before its (possibly shorter) retention applies. */
export const RETENTION_GRACE_DAYS = 14;

/** Overage can be sold only once Dodo and its usage meter are configured. */
export const isOverageConfigured = (edition: Edition = config.edition) =>
	isHostedEdition(edition) &&
	Boolean(config.billing.dodoApiKey && config.billing.overageEventName);

export interface OrgPlanState {
	plan: PlanName;
	allowOverage: boolean;
	previewUntil: Date | null;
}

export function limitsForOrg(
	{ plan, previewUntil }: Pick<OrgPlanState, "plan" | "previewUntil">,
	edition: Edition = config.edition,
): PlanLimits {
	if (!isHostedEdition(edition)) return UNLIMITED_LIMITS;
	if (plan === "free" && previewUntil && previewUntil.getTime() > Date.now())
		return PREVIEW_LIMITS;
	return HOSTED_PLANS[plan];
}

const planCache = new TtlCache<OrgPlanState>(30_000);
// Maps organizationId -> UTC period (YYYY-MM) known to be exhausted.
// Short TTL keeps multi-instance deploys converging quickly; forgetOrgPlan
// clears it immediately on plan changes.
const overLimitCache = new TtlCache<string>(60_000);

export const forgetOrgPlan = (organizationId: string) => {
	planCache.delete(organizationId);
	overLimitCache.delete(organizationId);
};

export async function getOrgPlanState(
	organizationId: string,
	conn: Db = db,
): Promise<OrgPlanState> {
	return planCache.wrap(organizationId, async () => {
		const [row] = await conn
			.select({
				plan: schema.organizations.plan,
				allowOverage: schema.organizations.allowOverage,
				previewUntil: schema.organizations.previewUntil,
			})
			.from(schema.organizations)
			.where(eq(schema.organizations.id, organizationId));
		return row ?? { plan: "free", allowOverage: false, previewUntil: null };
	});
}

const canUseOverage = (state: OrgPlanState, edition: Edition) =>
	state.plan !== "free" && state.allowOverage && isOverageConfigured(edition);

/**
 * Fast-fail guard run before inserting notifications so orgs already known to
 * be exhausted (or sending a single request larger than their entire monthly
 * quota) reject with 429 without doing wasted writes. No-op in self-hosted mode.
 */
export async function assertNotOverLimit(
	tx: Db,
	organizationId: string,
	amount?: number,
	edition: Edition = config.edition,
): Promise<void> {
	if (!isHostedEdition(edition)) return;

	if (overLimitCache.get(organizationId) === currentPeriod()) {
		throw new LimitExceededError(429, "monthly_notification_limit_exceeded");
	}

	if (amount === undefined || amount <= 0) return;
	const state = await getOrgPlanState(organizationId, tx);
	if (canUseOverage(state, edition)) return;
	const limit = limitsForOrg(state, edition).monthlyNotifications;
	if (limit !== null && amount > limit) {
		throw new LimitExceededError(429, "monthly_notification_limit_exceeded");
	}
}

/**
 * Atomically increments monthly notification usage inside the caller's
 * transaction using a single conditional upsert (`setWhere`). Call as late as
 * possible before commit to minimize row-lock hold time on `usage_monthly`.
 * Paid orgs that allow overage are never rejected: units past the quota add up
 * in `overage_units`, which a cron job reports to Dodo.
 * No-op in self-hosted mode.
 */
export async function recordAndCheckNotifications(
	tx: Db,
	organizationId: string,
	amount: number,
	edition: Edition = config.edition,
): Promise<void> {
	if (!isHostedEdition(edition) || amount <= 0) return;

	const state = await getOrgPlanState(organizationId, tx);
	const limit = limitsForOrg(state, edition).monthlyNotifications;
	if (limit === null) return;

	const period = currentPeriod();
	const { usageMonthly } = schema;

	if (canUseOverage(state, edition)) {
		await tx
			.insert(usageMonthly)
			.values({
				organizationId,
				period,
				notificationsSent: amount,
				overageUnits: Math.max(0, amount - limit),
			})
			.onConflictDoUpdate({
				target: [usageMonthly.organizationId, usageMonthly.period],
				set: {
					notificationsSent: sql`${usageMonthly.notificationsSent} + ${amount}`,
					overageUnits: sql`${usageMonthly.overageUnits} + greatest(0, least(${amount}, ${usageMonthly.notificationsSent} + ${amount} - ${limit}))`,
					updatedAt: sql`now()`,
				},
			});
		return;
	}

	// ON CONFLICT ... DO UPDATE ... setWhere does not run on initial INSERT.
	if (amount > limit) {
		throw new LimitExceededError(429, "monthly_notification_limit_exceeded");
	}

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
			setWhere: sql`${schema.usageMonthly.notificationsSent} + ${amount} <= ${limit}`,
		})
		.returning({ notificationsSent: schema.usageMonthly.notificationsSent });

	if (!row) {
		// Only cache as fully exhausted when a single notification cannot fit;
		// a rejected batch might still leave room for smaller sends.
		if (amount === 1) {
			overLimitCache.set(organizationId, period);
		}
		throw new LimitExceededError(429, "monthly_notification_limit_exceeded");
	}
}

/** Enforces per-plan project limit. No-op in self-hosted mode. */
export async function assertCanCreateProject(
	organizationId: string,
	conn: Db = db,
	edition: Edition = config.edition,
): Promise<void> {
	if (!isHostedEdition(edition)) return;

	const state = await getOrgPlanState(organizationId, conn);
	const maxProjects = limitsForOrg(state, edition).maxProjects;
	if (maxProjects === null) return;

	const [row] = await conn
		.select({ total: count() })
		.from(schema.projects)
		.where(eq(schema.projects.organizationId, organizationId));

	if ((row?.total ?? 0) >= maxProjects) {
		throw new LimitExceededError(403, "project_limit_exceeded");
	}
}

/**
 * Enforces the per-plan team size. The caller counts, holding the
 * organization's lock, so simultaneous invitations can't slip past.
 * No-op in self-hosted mode.
 */
export async function assertCanAddMember(
	organizationId: string,
	seatsUsed: number,
	conn: Db = db,
	edition: Edition = config.edition,
): Promise<void> {
	if (!isHostedEdition(edition)) return;
	const state = await getOrgPlanState(organizationId, conn);
	const max = limitsForOrg(state, edition).maxTeamMembers;
	if (max !== null && seatsUsed >= max) {
		throw new LimitExceededError(403, "team_limit_exceeded");
	}
}

/**
 * Concurrent stream limit for an org, or null when unlimited. Returns the
 * number so the caller can compare and add the stream without an `await` in
 * between, which would let simultaneous connections slip past.
 */
export async function maxConcurrentSse(
	organizationId: string,
	edition: Edition = config.edition,
): Promise<number | null> {
	if (!isHostedEdition(edition)) return null;
	const state = await getOrgPlanState(organizationId);
	return limitsForOrg(state, edition).maxConcurrentSse;
}

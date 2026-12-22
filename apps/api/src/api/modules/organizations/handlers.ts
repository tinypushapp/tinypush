import { and, count, eq } from "drizzle-orm";
import type { Request } from "express";
import type { z } from "zod";
import { config } from "../../../core/config.js";
import { db, schema } from "../../../core/db/index.js";
import {
	currentPeriod,
	forgetOrgPlan,
	isOverageConfigured,
	limitsForOrg,
} from "../../../core/limits.js";
import { first, type UserAuth } from "../../http/auth-context.js";
import { HttpError } from "../../http/errors.js";
import { getHub } from "../../realtime.js";
import type { updateOrganizationBody } from "./schemas.js";

const { memberships, organizations, projects, usageMonthly } = schema;

type Organization = typeof organizations.$inferSelect;

/** Public fields only: route handlers' results are sent as they are. */
async function present(org: Organization, concurrentSse: number) {
	return {
		id: org.id,
		name: org.name,
		suspendedAt: org.suspendedAt,
		suspendedReason: org.suspendedReason,
		createdAt: org.createdAt,
		usage: await getOrganizationUsage(org, concurrentSse),
	};
}

async function getOrganizationUsage(org: Organization, concurrentSse: number) {
	const organizationId = org.id;
	const { plan } = org;
	const period = currentPeriod();
	const [[usageRow], [projectRow], [memberRow]] = await Promise.all([
		db
			.select({ notificationsSent: usageMonthly.notificationsSent })
			.from(usageMonthly)
			.where(
				and(
					eq(usageMonthly.organizationId, organizationId),
					eq(usageMonthly.period, period),
				),
			),
		db
			.select({ total: count() })
			.from(projects)
			.where(eq(projects.organizationId, organizationId)),
		db
			.select({ total: count() })
			.from(memberships)
			.where(eq(memberships.organizationId, organizationId)),
	]);

	const limits = limitsForOrg(org);
	return {
		edition: config.edition,
		plan,
		previewUntil:
			plan === "free" && org.previewUntil && org.previewUntil > new Date()
				? org.previewUntil
				: null,
		allowOverage: isOverageConfigured() && plan !== "free" && org.allowOverage,
		overageAvailable: isOverageConfigured(),
		hasSubscription: org.billingSubscriptionId !== null,
		paymentOnHold: org.billingOnHoldSince !== null,
		notificationsThisMonth: usageRow?.notificationsSent ?? 0,
		monthlyNotificationLimit: limits.monthlyNotifications,
		projects: projectRow?.total ?? 0,
		projectLimit: limits.maxProjects,
		concurrentSse,
		concurrentSseLimit: limits.maxConcurrentSse,
		teamMembers: memberRow?.total ?? 0,
		teamMemberLimit: limits.maxTeamMembers,
		retentionDays: limits.retentionDays,
	};
}

export async function getOrganization({
	auth,
	req,
}: {
	auth: UserAuth;
	req: Request;
}) {
	const org = await db
		.select()
		.from(organizations)
		.where(eq(organizations.id, auth.organizationId))
		.then(first);
	return present(org, getHub(req).connectionsForOrg(auth.organizationId));
}

export async function updateOrganization({
	auth,
	body,
	req,
}: {
	auth: UserAuth;
	body: z.output<typeof updateOrganizationBody>;
	req: Request;
}) {
	if (body.allowOverage === true) {
		if (!isOverageConfigured()) {
			throw new HttpError(503, "overage_not_configured");
		}
		const current = await db
			.select({ plan: organizations.plan })
			.from(organizations)
			.where(eq(organizations.id, auth.organizationId))
			.then(first);
		if (current.plan === "free") {
			throw new HttpError(403, "overage_requires_paid_plan");
		}
	}

	const org = await db
		.update(organizations)
		.set({
			...(body.name !== undefined ? { name: body.name } : {}),
			...(body.allowOverage !== undefined
				? { allowOverage: body.allowOverage }
				: {}),
		})
		.where(eq(organizations.id, auth.organizationId))
		.returning()
		.then(first);

	if (body.allowOverage !== undefined) {
		forgetOrgPlan(auth.organizationId);
	}

	return present(org, getHub(req).connectionsForOrg(auth.organizationId));
}

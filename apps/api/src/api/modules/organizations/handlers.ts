import { and, count, eq } from "drizzle-orm";
import type { Request } from "express";
import type { z } from "zod";
import { config } from "../../../core/config.js";
import { db, schema } from "../../../core/db/index.js";
import type { PlanName } from "../../../core/db/schema.js";
import {
	currentPeriod,
	forgetOrgPlan,
	limitsForPlan,
} from "../../../core/limits.js";
import { first, type UserAuth } from "../../http/auth-context.js";
import { HttpError } from "../../http/errors.js";
import { getHub } from "../../realtime.js";
import type { updateOrganizationBody } from "./schemas.js";

const { organizations, projects, usageMonthly, users } = schema;

async function getOrganizationUsage(
	organizationId: string,
	plan: PlanName,
	allowOverage: boolean,
	concurrentSse: number,
) {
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
			.from(users)
			.where(eq(users.organizationId, organizationId)),
	]);

	const limits = limitsForPlan(plan);
	return {
		edition: config.edition,
		plan,
		allowOverage: plan !== "free" && allowOverage,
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
	const usage = await getOrganizationUsage(
		auth.organizationId,
		org.plan,
		org.allowOverage,
		getHub(req).connectionsForOrg(auth.organizationId),
	);
	return { ...org, usage };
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

	const usage = await getOrganizationUsage(
		auth.organizationId,
		org.plan,
		org.allowOverage,
		getHub(req).connectionsForOrg(auth.organizationId),
	);
	return { ...org, usage };
}

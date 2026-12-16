import { and, count, eq, gte } from "drizzle-orm";
import type { z } from "zod";
import { config } from "../../../core/config.js";
import { db, schema } from "../../../core/db/index.js";
import { uuidv7Floor } from "../../../core/ids.js";
import { first, type UserAuth } from "../../http/auth-context.js";
import type { updateOrganizationBody } from "./schemas.js";

const { organizations, notifications, projects } = schema;

const HOSTED_MONTHLY_NOTIFICATION_LIMIT = 100_000;
const HOSTED_PROJECT_LIMIT = 10;

async function getOrganizationUsage(organizationId: string) {
	const now = new Date();
	const monthStart = new Date(
		Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
	);
	const monthFloorId = uuidv7Floor(monthStart);

	const [[notifRow], [projectRow]] = await Promise.all([
		db
			.select({ total: count() })
			.from(notifications)
			.where(
				and(
					eq(notifications.organizationId, organizationId),
					gte(notifications.id, monthFloorId),
				),
			),
		db
			.select({ total: count() })
			.from(projects)
			.where(eq(projects.organizationId, organizationId)),
	]);

	const isHosted = config.edition === "hosted";
	return {
		edition: config.edition,
		notificationsThisMonth: notifRow?.total ?? 0,
		monthlyNotificationLimit: isHosted
			? HOSTED_MONTHLY_NOTIFICATION_LIMIT
			: null,
		projects: projectRow?.total ?? 0,
		projectLimit: isHosted ? HOSTED_PROJECT_LIMIT : null,
	};
}

export async function getOrganization({ auth }: { auth: UserAuth }) {
	const [org, usage] = await Promise.all([
		db
			.select()
			.from(organizations)
			.where(eq(organizations.id, auth.organizationId))
			.then(first),
		getOrganizationUsage(auth.organizationId),
	]);
	return { ...org, usage };
}

export async function updateOrganization({
	auth,
	body,
}: {
	auth: UserAuth;
	body: z.output<typeof updateOrganizationBody>;
}) {
	const [org, usage] = await Promise.all([
		db
			.update(organizations)
			.set({ name: body.name })
			.where(eq(organizations.id, auth.organizationId))
			.returning()
			.then(first),
		getOrganizationUsage(auth.organizationId),
	]);
	return { ...org, usage };
}

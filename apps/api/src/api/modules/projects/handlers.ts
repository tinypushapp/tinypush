import { and, desc, eq, sql } from "drizzle-orm";
import type { z } from "zod";
import { TtlCache } from "../../../core/cache.js";
import { db, schema } from "../../../core/db/index.js";
import { hoursAgo, uuidv7Floor } from "../../../core/ids.js";
import { assertCanCreateProject } from "../../../core/limits.js";
import { newVapidKeys } from "../../../core/vapid.js";
import { first, type UserAuth } from "../../http/auth-context.js";
import type { projectBody, projectParams } from "./schemas.js";

const { projects } = schema;
/** What the API returns for a project: never the VAPID keys. */
const columns = {
	id: projects.id,
	organizationId: projects.organizationId,
	name: projects.name,
	createdAt: projects.createdAt,
};
type Params = z.output<typeof projectParams>;
type Body = z.output<typeof projectBody>;

const ownedBy = (auth: UserAuth, projectId: string) =>
	and(
		eq(projects.id, projectId),
		eq(projects.organizationId, auth.organizationId),
	);

type Project = {
	id: string;
	organizationId: string;
	name: string;
	createdAt: Date;
};

/**
 * Ownership checks run on every nested project route (stats, keys, users...).
 * Cached per process for a short time; rename/delete invalidate locally, and
 * other instances catch up within the TTL (a deleted project has no rows left
 * to leak).
 */
const projectCache = new TtlCache<Project | null>(30_000);
const cacheKey = (orgId: string, projectId: string) => `${orgId}:${projectId}`;
export const forgetProject = (orgId: string, projectId: string) =>
	projectCache.delete(cacheKey(orgId, projectId));

/** Loads a project in the caller's organization, or 404s. Use for every nested project route. */
export async function loadProject(auth: UserAuth, projectId: string) {
	const row = await projectCache.wrap(
		cacheKey(auth.organizationId, projectId),
		async () =>
			(
				await db.select(columns).from(projects).where(ownedBy(auth, projectId))
			)[0] ?? null,
	);
	return first(row ? [row] : []);
}

/**
 * Per-project summary in one round trip. Each subquery is an index lookup:
 * keys by project_id, the latest notification and the 24h count via
 * notifications_project_idx (ids are uuidv7, so time ranges are id ranges).
 */
// Qualified by hand: drizzle leaves columns unqualified in single-table selects,
// and an unqualified "id" inside these subqueries would bind to the inner table.
const projectId = sql.raw(`"projects"."id"`);
export const projectSummaryColumns = (since: string) => ({
	activeApiKeys: sql<number>`(
		select count(*)::int from ${schema.apiKeys} k
		where k.project_id = ${projectId} and k.revoked_at is null
	)`.mapWith(Number),
	sentLast24h: sql<number>`(
		select count(*)::int from ${schema.notifications} n
		where n.project_id = ${projectId} and n.id >= ${since}::uuid
	)`.mapWith(Number),
	lastNotificationAt: sql<Date | null>`(
		select n.created_at from ${schema.notifications} n
		where n.project_id = ${projectId} order by n.id desc limit 1
	)`.mapWith((v: string | Date | null) => (v ? new Date(v) : null)),
});

export async function listProjects({ auth }: { auth: UserAuth }) {
	const data = await db
		.select({ ...columns, ...projectSummaryColumns(uuidv7Floor(hoursAgo(24))) })
		.from(projects)
		.where(eq(projects.organizationId, auth.organizationId))
		.orderBy(desc(projects.id));
	return { data };
}

export async function createProject({
	auth,
	body,
}: {
	auth: UserAuth;
	body: Body;
}) {
	await assertCanCreateProject(auth.organizationId);
	return first(
		await db
			.insert(projects)
			.values({
				organizationId: auth.organizationId,
				name: body.name,
				...newVapidKeys(),
			})
			.returning(columns),
	);
}

export async function getProject({
	auth,
	params,
}: {
	auth: UserAuth;
	params: Params;
}) {
	return loadProject(auth, params.projectId);
}

export async function updateProject({
	auth,
	params,
	body,
}: {
	auth: UserAuth;
	params: Params;
	body: Body;
}) {
	forgetProject(auth.organizationId, params.projectId);
	return first(
		await db
			.update(projects)
			.set({ name: body.name })
			.where(ownedBy(auth, params.projectId))
			.returning(columns),
	);
}

/** Deletes the project with its API keys and notifications. */
export async function deleteProject({
	auth,
	params,
}: {
	auth: UserAuth;
	params: Params;
}) {
	forgetProject(auth.organizationId, params.projectId);
	first(
		await db
			.delete(projects)
			.where(ownedBy(auth, params.projectId))
			.returning({ id: projects.id }),
	);
}

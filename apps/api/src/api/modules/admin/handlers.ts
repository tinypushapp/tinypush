import {
	and,
	count,
	desc,
	eq,
	gte,
	ilike,
	isNotNull,
	isNull,
	lt,
	or,
	sql,
} from "drizzle-orm";
import type { z } from "zod";
import { TtlCache } from "../../../core/cache.js";
import { db, schema } from "../../../core/db/index.js";
import { hoursAgo, uuidv7Floor } from "../../../core/ids.js";
import { logStore } from "../../../core/logs.js";
import { presenceIsLive } from "../../../core/presence.js";
import { first, type UserAuth } from "../../http/auth-context.js";
import { HttpError } from "../../http/errors.js";
import { toPage } from "../../http/pagination.js";
import {
	forgetAdminRole,
	forgetOrgSuspension,
	isSuperAdmin,
} from "../auth/middleware.js";
import { forgetProject, projectSummaryColumns } from "../projects/handlers.js";
import type {
	adminListQuery,
	adminOrgListQuery,
	adminOverview,
	idParams,
	logsQuery,
	suspendBody,
	updateUserBody,
} from "./schemas.js";

const {
	organizations: o,
	users: u,
	projects: p,
	notifications: n,
	memberships: m,
} = schema;
type ListQuery = z.output<typeof adminListQuery>;
type IdParams = { params: z.output<typeof idParams> };

// Qualified by hand (see projectSummaryColumns).
const orgId = sql.raw(`"organizations"."id"`);
const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
const since24h = () => uuidv7Floor(hoursAgo(24));

/** Exact count for small tables; the planner's estimate once that gets slow. */
async function fastCount(table: string) {
	const EXACT_BELOW = 100_000;
	const [est] = (await db.execute(
		sql`select greatest(reltuples, 0)::bigint as n from pg_class where oid = ${table}::regclass`,
	)) as unknown as { n: string }[];
	const estimate = Number(est?.n ?? 0);
	if (estimate >= EXACT_BELOW) return estimate;
	const [row] = (await db.execute(
		sql`select count(*)::int as n from ${sql.identifier(table)}`,
	)) as unknown as { n: number }[];
	return row?.n ?? 0;
}

const overviewCache = new TtlCache<z.input<typeof adminOverview>>(15_000, 1);

/** Platform-wide numbers. Cached for 15s: the page polls and every query here is a scan. */
export function getAdminOverview() {
	return overviewCache.wrap("overview", async () => {
		const since = since24h();
		const since30d = new Date(Date.now() - 29 * 86_400_000);
		since30d.setUTCHours(0, 0, 0, 0);
		const floor30d = uuidv7Floor(since30d);

		const [
			[orgs],
			[users],
			[projects],
			[keys],
			notifications,
			[online],
			[recentN],
			[recentUsers],
			[recentProjects],
			dailyN,
			dailyU,
			top,
		] = await Promise.all([
			db.select({ n: count() }).from(o),
			db.select({ n: count() }).from(u),
			db.select({ n: count() }).from(p),
			db
				.select({ n: count() })
				.from(schema.apiKeys)
				.where(sql`${schema.apiKeys.revokedAt} is null`),
			fastCount("notifications"),
			db
				.select({
					n: sql<number>`count(distinct (${schema.presence.projectId}, ${schema.presence.userId}))::int`,
				})
				.from(schema.presence)
				.where(presenceIsLive),
			db.select({ n: count() }).from(n).where(gte(n.id, since)),
			db.select({ n: count() }).from(u).where(gte(u.id, since)),
			db.select({ n: count() }).from(p).where(gte(p.id, since)),
			db
				.select({
					date: sql<string>`to_char(${n.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`,
					n: count(),
				})
				.from(n)
				.where(gte(n.id, floor30d))
				.groupBy(sql`1`),
			db
				.select({
					date: sql<string>`to_char(${u.createdAt} at time zone 'UTC', 'YYYY-MM-DD')`,
					n: count(),
				})
				.from(u)
				.where(gte(u.id, floor30d))
				.groupBy(sql`1`),
			db
				.select({
					id: p.id,
					name: p.name,
					organizationName: o.name,
					sent: count(),
				})
				.from(n)
				.innerJoin(p, eq(p.id, n.projectId))
				.innerJoin(o, eq(o.id, p.organizationId))
				.where(gte(n.id, since))
				.groupBy(p.id, o.name)
				.orderBy(desc(count()))
				.limit(5),
		]);

		const byDateN = new Map(dailyN.map((r) => [r.date, r.n]));
		const byDateU = new Map(dailyU.map((r) => [r.date, r.n]));
		const daily = Array.from({ length: 30 }, (_, i) => {
			const date = new Date(since30d.getTime() + i * 86_400_000)
				.toISOString()
				.slice(0, 10);
			return {
				date,
				notifications: byDateN.get(date) ?? 0,
				signups: byDateU.get(date) ?? 0,
			};
		});

		return {
			totals: {
				organizations: orgs?.n ?? 0,
				users: users?.n ?? 0,
				projects: projects?.n ?? 0,
				activeApiKeys: keys?.n ?? 0,
				notifications,
				onlineUsers: online?.n ?? 0,
			},
			last24h: {
				notifications: recentN?.n ?? 0,
				signups: recentUsers?.n ?? 0,
				projects: recentProjects?.n ?? 0,
			},
			daily,
			topProjects: top,
			generatedAt: new Date(),
		};
	});
}

export async function listAdminOrganizations({
	query,
}: {
	query: z.output<typeof adminOrgListQuery>;
}) {
	const since = since24h();
	const q = query.search;
	const rows = await db
		.select({
			id: o.id,
			name: o.name,
			suspendedAt: o.suspendedAt,
			suspendedReason: o.suspendedReason,
			createdAt: o.createdAt,
			ownerEmail: sql<string | null>`(
				select x.email from ${m} y join ${u} x on x.id = y.user_id
				where y.organization_id = ${orgId} and y.role = 'owner' order by y.created_at, x.id limit 1
			)`,
			users:
				sql<number>`(select count(*)::int from ${m} x where x.organization_id = ${orgId})`.mapWith(
					Number,
				),
			projects:
				sql<number>`(select count(*)::int from ${p} x where x.organization_id = ${orgId})`.mapWith(
					Number,
				),
			sentLast24h: sql<number>`(
				select count(*)::int from ${n} x
				where x.project_id in (select id from ${p} y where y.organization_id = ${orgId})
				and x.id >= ${since}::uuid
			)`.mapWith(Number),
		})
		.from(o)
		.where(
			and(
				query.cursor ? lt(o.id, query.cursor) : undefined,
				query.status === "suspended" ? isNotNull(o.suspendedAt) : undefined,
				query.status === "active" ? isNull(o.suspendedAt) : undefined,
				q
					? or(
							ilike(o.name, like(q)),
							sql`exists (select 1 from ${m} y join ${u} x on x.id = y.user_id where y.organization_id = ${orgId} and x.email ilike ${like(q)})`,
						)
					: undefined,
			),
		)
		.orderBy(desc(o.id))
		.limit(query.limit + 1);
	return toPage(rows, query.limit);
}

async function setSuspended(
	auth: UserAuth,
	id: string,
	value: { suspendedAt: Date | null; suspendedReason: string | null },
) {
	if (id === auth.organizationId)
		throw new HttpError(400, "cannot_suspend_own_organization");
	first(
		await db.update(o).set(value).where(eq(o.id, id)).returning({ id: o.id }),
	);
	forgetOrgSuspension(id);
}

/** Blocks the organization's API keys, inbox tokens and dashboard. Data is kept. */
export async function suspendAdminOrganization({
	auth,
	params,
	body,
}: { auth: UserAuth; body: z.output<typeof suspendBody> } & IdParams) {
	await setSuspended(auth, params.id, {
		suspendedAt: new Date(),
		suspendedReason: body.reason || null,
	});
	console.warn(`admin: organization ${params.id} suspended by ${auth.userId}`);
}

export async function unsuspendAdminOrganization({
	auth,
	params,
}: { auth: UserAuth } & IdParams) {
	await setSuspended(auth, params.id, {
		suspendedAt: null,
		suspendedReason: null,
	});
	console.log(`admin: organization ${params.id} reinstated by ${auth.userId}`);
}

export async function deleteAdminOrganization({
	auth,
	params,
}: { auth: UserAuth } & IdParams) {
	if (params.id === auth.organizationId)
		throw new HttpError(400, "cannot_delete_own_organization");
	await db.transaction(async (tx) => {
		// Deleting it deletes the accounts that open it at sign-in. Point those
		// that also belong elsewhere to another organization first.
		await tx.execute(sql`
			update ${u} set organization_id = other.organization_id
			from (
				select distinct on (user_id) user_id, organization_id from ${m}
				where organization_id <> ${params.id} order by user_id, created_at
			) other
			where ${u.id} = other.user_id and ${u.organizationId} = ${params.id}`);
		first(
			await tx.delete(o).where(eq(o.id, params.id)).returning({ id: o.id }),
		);
	});
}

export async function listAdminProjects({ query }: { query: ListQuery }) {
	const q = query.search;
	const rows = await db
		.select({
			id: p.id,
			name: p.name,
			organizationId: p.organizationId,
			organizationName: o.name,
			organizationSuspended: sql<boolean>`${o.suspendedAt} is not null`,
			createdAt: p.createdAt,
			...projectSummaryColumns(since24h()),
		})
		.from(p)
		.innerJoin(o, eq(o.id, p.organizationId))
		.where(
			and(
				query.cursor ? lt(p.id, query.cursor) : undefined,
				q
					? or(
							ilike(p.name, like(q)),
							ilike(o.name, like(q)),
							sql`${p.id}::text = ${q}`,
						)
					: undefined,
			),
		)
		.orderBy(desc(p.id))
		.limit(query.limit + 1);
	return toPage(rows, query.limit);
}

export async function deleteAdminProject({ params }: IdParams) {
	const row = first(
		await db
			.delete(p)
			.where(eq(p.id, params.id))
			.returning({ id: p.id, organizationId: p.organizationId }),
	);
	forgetProject(row.organizationId, row.id);
}

const adminUserCols = {
	id: u.id,
	email: u.email,
	role: u.role,
	organizationId: u.organizationId,
	organizationName: o.name,
	createdAt: u.createdAt,
};

export async function listAdminUsers({ query }: { query: ListQuery }) {
	const q = query.search;
	const rows = await db
		.select(adminUserCols)
		.from(u)
		.innerJoin(o, eq(o.id, u.organizationId))
		.where(
			and(
				query.cursor ? lt(u.id, query.cursor) : undefined,
				q ? or(ilike(u.email, like(q)), ilike(o.name, like(q))) : undefined,
			),
		)
		.orderBy(desc(u.id))
		.limit(query.limit + 1);
	const page = toPage(rows, query.limit);
	return {
		...page,
		data: page.data.map((r) => ({ ...r, isSuperAdmin: isSuperAdmin(r) })),
	};
}

export async function updateAdminUser({
	auth,
	params,
	body,
}: { auth: UserAuth; body: z.output<typeof updateUserBody> } & IdParams) {
	if (params.id === auth.userId && body.role !== "admin")
		throw new HttpError(400, "cannot_demote_yourself");
	await db.update(u).set({ role: body.role }).where(eq(u.id, params.id));
	forgetAdminRole(params.id);
	const row = first(
		await db
			.select(adminUserCols)
			.from(u)
			.innerJoin(o, eq(o.id, u.organizationId))
			.where(eq(u.id, params.id)),
	);
	return { ...row, isSuperAdmin: isSuperAdmin(row) };
}

export function listLogs({ query }: { query: z.output<typeof logsQuery> }) {
	return logStore.query(query);
}

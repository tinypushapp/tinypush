import { and, count, isNull, like, max, sql } from "drizzle-orm";
import type { z } from "zod";
import { db, schema } from "../../../core/db/index.js";
import type { UserAuth } from "../../http/auth-context.js";
import { filterNotifications } from "../notifications/filters.js";
import { loadProject } from "../projects/handlers.js";
import type { projectParams } from "../projects/schemas.js";
import type { statsQuery, usersQuery } from "./schemas.js";
import { currentZoneName } from "./time-zones.js";

const { notifications: n } = schema;
// Byte order: predictable sorting and a stable keyset cursor, independent of DB locale.
const userIdC = sql`${n.userId} collate "C"`;
const counts = {
	sent: count(),
	seen: count(n.seenAt),
	read: count(n.readAt),
	archived: count(n.archivedAt),
};
type Params = z.output<typeof projectParams>;

export async function getProjectStats({
	auth,
	params,
	query,
}: {
	auth: UserAuth;
	params: Params;
	query: z.output<typeof statsQuery>;
}) {
	const project = await loadProject(auth, params.projectId);
	const where = filterNotifications(project.id, query);
	const day = sql<string>`to_char(${n.createdAt} AT TIME ZONE ${currentZoneName(query.tz)}, 'YYYY-MM-DD')`;

	const [totals, daily, categories] = await Promise.all([
		db.select(counts).from(n).where(where),
		// Group/order by position: the tz parameter makes the expression differ textually.
		db
			.select({ date: day, ...counts })
			.from(n)
			.where(where)
			.groupBy(sql`1`)
			.orderBy(sql`1`),
		db
			.select({ category: n.category, ...counts })
			.from(n)
			.where(where)
			.groupBy(n.category)
			.orderBy(sql`count(*) desc`),
	]);
	return {
		totals: totals[0] ?? { sent: 0, seen: 0, read: 0, archived: 0 },
		daily,
		categories,
	};
}

/** Distinct recipients in the project, ordered by user id (keyset pagination). */
export async function listProjectUsers({
	auth,
	params,
	query,
}: {
	auth: UserAuth;
	params: Params;
	query: z.output<typeof usersQuery>;
}) {
	const project = await loadProject(auth, params.projectId);
	const escaped = query.search?.replace(/[\\%_]/g, (c) => `\\${c}`);
	const rows = await db
		.select({
			userId: n.userId,
			sent: count(),
			unread: sql<number>`(count(*) filter (where ${isNull(n.readAt)}))::int`,
			lastSentAt: max(n.createdAt),
		})
		.from(n)
		.where(
			and(
				filterNotifications(project.id, query),
				escaped ? like(n.userId, `${escaped}%`) : undefined,
				query.cursor ? sql`${userIdC} > ${query.cursor}` : undefined,
			),
		)
		.groupBy(n.userId)
		.orderBy(userIdC)
		.limit(query.limit + 1);

	const data = rows
		.slice(0, query.limit)
		.map((r) => ({ ...r, lastSentAt: r.lastSentAt ?? new Date(0) }));
	return {
		data,
		nextCursor:
			rows.length > query.limit ? (data.at(-1)?.userId ?? null) : null,
	};
}

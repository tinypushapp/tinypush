import { and, count, countDistinct, eq, min } from "drizzle-orm";
import type { z } from "zod";
import { db, schema } from "../../../core/db/index.js";
import { presenceIsLive } from "../../../core/presence.js";
import type { UserAuth } from "../../http/auth-context.js";
import { loadProject } from "../projects/handlers.js";
import type { projectParams } from "../projects/schemas.js";

const { presence: p } = schema;
const MAX_USERS = 200;

/** Who is connected to the project's inbox stream right now, across all API instances. */
export async function getProjectPresence({
	auth,
	params,
}: {
	auth: UserAuth;
	params: z.output<typeof projectParams>;
}) {
	const project = await loadProject(auth, params.projectId);
	const live = and(eq(p.projectId, project.id), presenceIsLive);

	const [totals, data] = await Promise.all([
		db
			.select({ connections: count(), users: countDistinct(p.userId) })
			.from(p)
			.where(live),
		db
			.select({
				userId: p.userId,
				connections: count(),
				connectedAt: min(p.connectedAt),
			})
			.from(p)
			.where(live)
			.groupBy(p.userId)
			.orderBy(min(p.connectedAt))
			.limit(MAX_USERS),
	]);
	return {
		...(totals[0] ?? { connections: 0, users: 0 }),
		data: data.map((u) => ({ ...u, connectedAt: u.connectedAt ?? new Date() })),
	};
}

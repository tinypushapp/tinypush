import { and, desc, eq } from "drizzle-orm";
import type { z } from "zod";
import { db, schema } from "../../../core/db/index.js";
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

/** Loads a project in the caller's organization, or 404s. Use for every nested project route. */
export async function loadProject(auth: UserAuth, projectId: string) {
	return first(
		await db.select(columns).from(projects).where(ownedBy(auth, projectId)),
	);
}

export async function listProjects({ auth }: { auth: UserAuth }) {
	const data = await db
		.select(columns)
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
	first(
		await db
			.delete(projects)
			.where(ownedBy(auth, params.projectId))
			.returning({ id: projects.id }),
	);
}

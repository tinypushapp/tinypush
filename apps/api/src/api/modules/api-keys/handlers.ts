import { and, desc, eq, isNull } from "drizzle-orm";
import type { z } from "zod";
import { db, schema } from "../../../core/db/index.js";
import { first, type UserAuth } from "../../http/auth-context.js";
import { generateApiKey } from "../auth/crypto.js";
import { loadProject } from "../projects/handlers.js";
import type { projectParams } from "../projects/schemas.js";
import type { apiKeyParams, createApiKeyBody } from "./schemas.js";

const { apiKeys } = schema;
const publicCols = {
	id: apiKeys.id,
	projectId: apiKeys.projectId,
	name: apiKeys.name,
	prefix: apiKeys.prefix,
	lastUsedAt: apiKeys.lastUsedAt,
	revokedAt: apiKeys.revokedAt,
	createdAt: apiKeys.createdAt,
};

export async function listApiKeys({
	auth,
	params,
}: {
	auth: UserAuth;
	params: z.output<typeof projectParams>;
}) {
	const project = await loadProject(auth, params.projectId);
	const data = await db
		.select(publicCols)
		.from(apiKeys)
		.where(eq(apiKeys.projectId, project.id))
		.orderBy(desc(apiKeys.id));
	return { data };
}

export async function createApiKey({
	auth,
	params,
	body,
}: {
	auth: UserAuth;
	params: z.output<typeof projectParams>;
	body: z.output<typeof createApiKeyBody>;
}) {
	const project = await loadProject(auth, params.projectId);
	const { key, prefix, hash } = generateApiKey();
	const row = first(
		await db
			.insert(apiKeys)
			.values({
				organizationId: project.organizationId,
				projectId: project.id,
				name: body.name,
				prefix,
				keyHash: hash,
			})
			.returning(publicCols),
	);
	// The plaintext key is returned once and never stored.
	return { ...row, key };
}

export async function revokeApiKey({
	auth,
	params,
}: {
	auth: UserAuth;
	params: z.output<typeof apiKeyParams>;
}) {
	const project = await loadProject(auth, params.projectId);
	first(
		await db
			.update(apiKeys)
			.set({ revokedAt: new Date() })
			.where(
				and(
					eq(apiKeys.id, params.keyId),
					eq(apiKeys.projectId, project.id),
					isNull(apiKeys.revokedAt),
				),
			)
			.returning({ id: apiKeys.id }),
	);
}

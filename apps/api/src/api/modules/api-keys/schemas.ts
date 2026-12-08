import { z } from "zod";
import { projectParams } from "../projects/schemas.js";

export const createApiKeyBody = z.object({ name: z.string().min(1).max(100) });
export const apiKeyParams = projectParams.extend({ keyId: z.uuid() });

export const apiKey = z.object({
	id: z.uuid(),
	projectId: z.uuid(),
	name: z.string(),
	prefix: z.string(),
	lastUsedAt: z.date().nullable(),
	revokedAt: z.date().nullable(),
	createdAt: z.date(),
});
export const apiKeyList = z.object({ data: z.array(apiKey) });
export const createdApiKey = apiKey.extend({
	key: z.string().describe("Full secret key. Shown only once."),
});

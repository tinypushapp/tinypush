import { createApiKey, listApiKeys, revokeApiKey } from "@tinypush/sdk";
import { unwrap } from "../../../api.ts";

export const apiKeysService = {
	list(projectId: string) {
		return unwrap(listApiKeys({ path: { projectId } }));
	},
	create(projectId: string, name: string) {
		return unwrap(createApiKey({ path: { projectId }, body: { name } }));
	},
	revoke(projectId: string, keyId: string) {
		return unwrap(revokeApiKey({ path: { projectId, keyId } }));
	},
};

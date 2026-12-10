import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiKeysService } from "../services/apiKeys.service.ts";

export function useApiKeys(projectId: string) {
	const qc = useQueryClient();
	const queryKey = ["apiKeys", projectId];

	const keys = useQuery({
		queryKey,
		queryFn: () => apiKeysService.list(projectId),
	});

	const create = useMutation({
		mutationFn: (name: string) => apiKeysService.create(projectId, name),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey });
		},
	});

	const revoke = useMutation({
		mutationFn: (keyId: string) => apiKeysService.revoke(projectId, keyId),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey });
		},
	});

	return { keys, create, revoke };
}

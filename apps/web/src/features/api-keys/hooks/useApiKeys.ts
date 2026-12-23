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
			// The project list shows how many keys each one has.
			qc.invalidateQueries({ queryKey: ["projects"], exact: true });
		},
	});

	const revoke = useMutation({
		mutationFn: (keyId: string) => apiKeysService.revoke(projectId, keyId),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey });
			// The project list shows how many keys each one has.
			qc.invalidateQueries({ queryKey: ["projects"], exact: true });
		},
	});

	return { keys, create, revoke };
}

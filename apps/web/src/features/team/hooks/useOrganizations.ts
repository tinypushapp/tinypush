import { useMutation, useQuery } from "@tanstack/react-query";
import { session } from "../../../session.ts";
import { teamService } from "../services/team.service.ts";

export function useOrganizations(enabled: boolean) {
	return useQuery({
		queryKey: ["organizations"],
		queryFn: () => teamService.listOrganizations(),
		enabled,
	});
}

export function useSwitchOrganization() {
	return useMutation({
		mutationFn: (id: string) => teamService.switchOrganization(id),
		onSuccess: ({ token }) => session.reopen(token),
	});
}

import { useQuery } from "@tanstack/react-query";
import {
	type StatsQueryParams,
	statsService,
} from "../services/stats.service.ts";

export function useProjectStats(projectId: string, query: StatsQueryParams) {
	return useQuery({
		queryKey: ["stats", projectId, query],
		queryFn: () => statsService.getStats(projectId, query),
		placeholderData: (prev) => prev,
	});
}

export function useProjectPresence(projectId: string) {
	const query = useQuery({
		queryKey: ["presence", projectId],
		queryFn: () => statsService.getPresence(projectId),
		refetchInterval: 10_000,
	});
	const online = new Map(query.data?.data.map((u) => [u.userId, u]) ?? []);
	return { ...query, online };
}

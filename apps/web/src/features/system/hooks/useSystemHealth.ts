import { useQuery } from "@tanstack/react-query";
import { session } from "../../../session.ts";
import { systemService } from "../services/system.service.ts";

const HEALTH_POLL_MS = 10_000;

/** API, database, worker and queue health. Refreshes every 10s; shared by top bar and /system. */
export function useSystemHealth() {
	return useQuery({
		queryKey: ["system-health"],
		queryFn: () => systemService.getHealth(),
		refetchInterval: HEALTH_POLL_MS,
		enabled: !!session.get(),
	});
}

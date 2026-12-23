import { useQuery } from "@tanstack/react-query";
import { session } from "../../../session.ts";
import { systemService } from "../services/system.service.ts";

const BACKGROUND_POLL_MS = 60_000;

/** API, database, worker and queue health, shared by the sidebar and /system. */
export function useSystemHealth(pollMs = BACKGROUND_POLL_MS) {
	return useQuery({
		queryKey: ["system-health"],
		queryFn: () => systemService.getHealth(),
		refetchInterval: pollMs,
		enabled: !!session.get(),
	});
}

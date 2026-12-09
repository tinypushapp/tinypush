import { useQuery } from "@tanstack/react-query";
import { getSystemHealth } from "@tinypush/sdk";
import { unwrap } from "./api.ts";
import { session } from "./session.ts";

/** API, database, worker and queue health. Refreshes every 10s; shared by the top bar and the System page. */
export const useSystemHealth = () =>
	useQuery({
		queryKey: ["system-health"],
		queryFn: () => unwrap(getSystemHealth()),
		refetchInterval: 10_000,
		enabled: !!session.get(),
	});

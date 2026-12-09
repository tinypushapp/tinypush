import { useQuery } from "@tanstack/react-query";
import { getProjectPresence } from "@tinypush/sdk";
import { unwrap } from "./api.ts";

/** Who's connected to the project's live inbox stream. Refreshes every 10s. */
export function usePresence(projectId: string) {
	const query = useQuery({
		queryKey: ["presence", projectId],
		queryFn: () => unwrap(getProjectPresence({ path: { projectId } })),
		refetchInterval: 10_000,
	});
	const online = new Map(query.data?.data.map((u) => [u.userId, u]) ?? []);
	return { ...query, online };
}

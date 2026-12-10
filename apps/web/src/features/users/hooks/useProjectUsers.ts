import { useInfiniteQuery } from "@tanstack/react-query";
import {
	type UsersQueryParams,
	usersService,
} from "../services/users.service.ts";

export function useProjectUsers(
	projectId: string,
	query: Omit<UsersQueryParams, "cursor">,
) {
	return useInfiniteQuery({
		queryKey: ["users", projectId, query],
		queryFn: ({ pageParam }) =>
			usersService.list(
				projectId,
				pageParam ? { ...query, cursor: pageParam } : query,
			),
		initialPageParam: "",
		getNextPageParam: (last) => last.nextCursor ?? undefined,
	});
}

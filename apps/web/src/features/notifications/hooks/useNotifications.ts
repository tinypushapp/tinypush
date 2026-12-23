import {
	useInfiniteQuery,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";
import {
	type NotificationsQueryParams,
	notificationsService,
	type SendNotificationBody,
} from "../services/notifications.service.ts";

export function useNotificationsList(
	projectId: string,
	query: Omit<NotificationsQueryParams, "cursor">,
	refetchIntervalMs: number | false = false,
) {
	return useInfiniteQuery({
		queryKey: ["notifications", projectId, query],
		queryFn: ({ pageParam }) =>
			notificationsService.list(
				projectId,
				pageParam ? { ...query, cursor: pageParam } : query,
			),
		initialPageParam: "",
		getNextPageParam: (last) => last.nextCursor ?? undefined,
		refetchInterval: refetchIntervalMs,
	});
}

export function useSendNotification(projectId: string) {
	const qc = useQueryClient();

	return useMutation({
		mutationFn: (body: SendNotificationBody) =>
			notificationsService.send(projectId, body),
		onSuccess: () => {
			for (const key of ["notifications", "stats", "users"]) {
				qc.invalidateQueries({ queryKey: [key, projectId] });
			}
			qc.invalidateQueries({ queryKey: ["projects"], exact: true });
		},
	});
}

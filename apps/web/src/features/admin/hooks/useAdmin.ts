import {
	keepPreviousData,
	useInfiniteQuery,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import {
	type AdminListQuery,
	adminService,
	type LogsQuery,
	type OrgStatus,
} from "../services/admin.service.ts";

const OVERVIEW_POLL_MS = 30_000;
const LOGS_POLL_MS = 5_000;

export function useAdminOverview() {
	return useQuery({
		queryKey: ["admin", "overview"],
		queryFn: adminService.overview,
		refetchInterval: OVERVIEW_POLL_MS,
	});
}

interface Page<T> {
	data: T[];
	nextCursor: string | null;
}

/** Keyset-paginated admin list with server-side search. */
function usePagedList<T>(
	kind: string,
	search: string,
	load: (q: AdminListQuery) => Promise<Page<T>>,
) {
	return useInfiniteQuery({
		queryKey: ["admin", kind, search],
		queryFn: ({ pageParam }) =>
			load({ search: search || undefined, cursor: pageParam }),
		initialPageParam: undefined as string | undefined,
		getNextPageParam: (last) => last.nextCursor ?? undefined,
		placeholderData: keepPreviousData,
	});
}

export const useAdminOrganizations = (search: string, status?: OrgStatus) =>
	usePagedList(`organizations:${status ?? "all"}`, search, (q) =>
		adminService.organizations({ ...q, ...(status && { status }) }),
	);
export const useAdminProjects = (search: string) =>
	usePagedList("projects", search, adminService.projects);
export const useAdminUsers = (search: string) =>
	usePagedList("users", search, adminService.users);

export function useAdminMutations() {
	const qc = useQueryClient();
	const refresh = () => qc.invalidateQueries({ queryKey: ["admin"] });
	return {
		deleteOrganization: useMutation({
			mutationFn: adminService.deleteOrganization,
			onSuccess: refresh,
		}),
		suspendOrganization: useMutation({
			mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
				adminService.suspendOrganization(id, reason),
			onSuccess: refresh,
		}),
		unsuspendOrganization: useMutation({
			mutationFn: adminService.unsuspendOrganization,
			onSuccess: refresh,
		}),
		deleteProject: useMutation({
			mutationFn: adminService.deleteProject,
			onSuccess: () => {
				void refresh();
				void qc.invalidateQueries({ queryKey: ["projects"] });
			},
		}),
		setRole: useMutation({
			mutationFn: ({ id, role }: { id: string; role: "member" | "admin" }) =>
				adminService.setRole(id, role),
			onSuccess: refresh,
		}),
	};
}

export type LogRange = "1h" | "24h" | "7d" | "all";

const RANGE_MS: Record<LogRange, number | undefined> = {
	"1h": 3_600_000,
	"24h": 86_400_000,
	"7d": 7 * 86_400_000,
	all: undefined,
};

/**
 * Logs, newest first. `since` is computed when each page loads, so the key
 * stays stable while the window moves with the clock.
 */
export function useLogs(
	query: Omit<LogsQuery, "before" | "since">,
	range: LogRange,
	isLive: boolean,
) {
	return useInfiniteQuery({
		queryKey: ["admin", "logs", query, range],
		queryFn: ({ pageParam }) => {
			const ms = RANGE_MS[range];
			return adminService.logs({
				...query,
				...(ms !== undefined && {
					since: new Date(Date.now() - ms).toISOString(),
				}),
				...(pageParam !== undefined && { before: pageParam }),
			});
		},
		initialPageParam: undefined as number | undefined,
		getNextPageParam: (last) => last.nextCursor ?? undefined,
		refetchInterval: isLive ? LOGS_POLL_MS : false,
		placeholderData: keepPreviousData,
	});
}

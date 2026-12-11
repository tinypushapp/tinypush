import {
	deleteAdminOrganization,
	deleteAdminProject,
	getAdminOverview,
	listAdminOrganizations,
	listAdminProjects,
	listAdminUsers,
	listLogs,
	suspendAdminOrganization,
	unsuspendAdminOrganization,
	updateAdminUser,
} from "@tinypush/sdk";
import { unwrap } from "../../../api.ts";

export interface AdminListQuery {
	search?: string;
	cursor?: string;
}

export type OrgStatus = "active" | "suspended";

export interface LogsQuery {
	source?: "api" | "worker";
	level?: "debug" | "info" | "warn" | "error";
	search?: string;
	/** ISO time; only logs at or after it. */
	since?: string;
	before?: number;
}

export const adminService = {
	overview: () => unwrap(getAdminOverview()),
	organizations: (query: AdminListQuery & { status?: OrgStatus }) =>
		unwrap(listAdminOrganizations({ query: { limit: 50, ...query } })),
	suspendOrganization: (id: string, reason?: string) =>
		unwrap(
			suspendAdminOrganization({
				path: { id },
				body: reason ? { reason } : {},
			}),
		),
	unsuspendOrganization: (id: string) =>
		unwrap(unsuspendAdminOrganization({ path: { id } })),
	deleteOrganization: (id: string) =>
		unwrap(deleteAdminOrganization({ path: { id } })),
	projects: (query: AdminListQuery) =>
		unwrap(listAdminProjects({ query: { limit: 50, ...query } })),
	deleteProject: (id: string) => unwrap(deleteAdminProject({ path: { id } })),
	users: (query: AdminListQuery) =>
		unwrap(listAdminUsers({ query: { limit: 50, ...query } })),
	setRole: (id: string, role: "member" | "admin") =>
		unwrap(updateAdminUser({ path: { id }, body: { role } })),
	logs: (query: LogsQuery) =>
		unwrap(listLogs({ query: { limit: 200, ...query } })),
};

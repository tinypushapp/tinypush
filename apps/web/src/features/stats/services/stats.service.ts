import { getProjectPresence, getProjectStats } from "@tinypush/sdk";
import { unwrap } from "../../../api.ts";

export interface StatsQueryParams {
	from?: string;
	to?: string;
	category?: string;
	userId?: string;
	tz: string;
}

export const statsService = {
	getStats(projectId: string, query: StatsQueryParams) {
		return unwrap(getProjectStats({ path: { projectId }, query }));
	},
	getPresence(projectId: string) {
		return unwrap(getProjectPresence({ path: { projectId } }));
	},
};

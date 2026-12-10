import { listProjectUsers } from "@tinypush/sdk";
import { unwrap } from "../../../api.ts";

export interface UsersQueryParams {
	limit: number;
	cursor?: string;
	from?: string;
	to?: string;
	category?: string;
	search?: string;
}

export const usersService = {
	list(projectId: string, query: UsersQueryParams) {
		return unwrap(
			listProjectUsers({
				path: { projectId },
				query,
			}),
		);
	},
};

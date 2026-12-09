import { getOrganization, listProjects, me } from "@tinypush/sdk";
import { unwrap } from "../../../api.ts";

export const homeService = {
	getMe() {
		return unwrap(me());
	},
	getOrganization() {
		return unwrap(getOrganization());
	},
	listProjects() {
		return unwrap(listProjects());
	},
};

import { getOrganization, me } from "@tinypush/sdk";
import { unwrap } from "../../../api.ts";

export const homeService = {
	getMe() {
		return unwrap(me());
	},
	getOrganization() {
		return unwrap(getOrganization());
	},
};

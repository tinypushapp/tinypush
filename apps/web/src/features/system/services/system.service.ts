import { getSystemHealth } from "@tinypush/sdk";
import { unwrap } from "../../../api.ts";

export const systemService = {
	getHealth() {
		return unwrap(getSystemHealth());
	},
};

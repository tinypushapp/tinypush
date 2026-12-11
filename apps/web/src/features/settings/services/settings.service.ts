import {
	changePassword,
	getOrganization,
	me,
	updateOrganization,
} from "@tinypush/sdk";
import { unwrap } from "../../../api.ts";

export const settingsService = {
	getOrganization() {
		return unwrap(getOrganization());
	},
	updateOrganization(name: string) {
		return unwrap(updateOrganization({ body: { name } }));
	},
	getMe() {
		return unwrap(me());
	},
	changePassword(currentPassword: string, newPassword: string) {
		return unwrap(changePassword({ body: { currentPassword, newPassword } }));
	},
};

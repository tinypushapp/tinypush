import {
	changePassword,
	changePlan,
	createCheckoutSession,
	createPortalSession,
	getOrganization,
	listBillingHistory,
	me,
	updateOrganization,
} from "@tinypush/sdk";
import { unwrap } from "../../../api.ts";

export const settingsService = {
	getOrganization() {
		return unwrap(getOrganization());
	},
	updateOrganization(body: { name?: string; allowOverage?: boolean }) {
		return unwrap(updateOrganization({ body }));
	},
	getMe() {
		return unwrap(me());
	},
	changePassword(currentPassword: string, newPassword: string) {
		return unwrap(changePassword({ body: { currentPassword, newPassword } }));
	},
	createCheckout(plan: "pro" | "scale") {
		return unwrap(createCheckoutSession({ body: { plan } }));
	},
	changePlan(plan: "pro" | "scale") {
		return unwrap(changePlan({ body: { plan } }));
	},
	createPortal() {
		return unwrap(createPortalSession());
	},
	getBillingHistory() {
		return unwrap(listBillingHistory());
	},
};

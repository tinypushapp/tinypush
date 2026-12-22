import { route } from "../../http/route.js";
import {
	changePlan,
	createCheckoutSession,
	createPortalSession,
	listBillingHistory,
} from "./handlers.js";
import {
	billingHistoryResponse,
	billingUrlResponse,
	checkoutBody,
} from "./schemas.js";

const tags = ["Billing"];

export const billingRoutes = [
	route({
		method: "get",
		path: "/v1/billing/history",
		summary: "List recent Dodo Payments charges for your organization",
		tags,
		auth: "user",
		ownerOnly: true,
		response: billingHistoryResponse,
		handler: listBillingHistory,
	}),
	route({
		method: "post",
		path: "/v1/billing/checkout",
		summary: "Create a Dodo Payments checkout session to upgrade your plan",
		tags,
		auth: "user",
		ownerOnly: true,
		body: checkoutBody,
		response: billingUrlResponse,
		handler: createCheckoutSession,
	}),
	route({
		method: "post",
		path: "/v1/billing/change-plan",
		summary: "Move your existing subscription to another paid plan (prorated)",
		tags,
		auth: "user",
		ownerOnly: true,
		body: checkoutBody,
		handler: changePlan,
	}),
	route({
		method: "post",
		path: "/v1/billing/portal",
		summary: "Open the Dodo Payments customer portal to manage billing",
		tags,
		auth: "user",
		ownerOnly: true,
		response: billingUrlResponse,
		handler: createPortalSession,
	}),
];

import { z } from "zod";

export const paidPlan = z.enum(["pro", "scale"]);
export type PaidPlan = z.infer<typeof paidPlan>;

export const checkoutBody = z.object({
	plan: paidPlan,
});

export const billingUrlResponse = z.object({
	url: z.url(),
});

export const billingPayment = z.object({
	id: z.string(),
	createdAt: z.string(),
	amount: z.number().int(),
	currency: z.string(),
	status: z.string().nullable(),
	invoiceId: z.string().nullable(),
	cardLastFour: z.string().nullable(),
	cardNetwork: z.string().nullable(),
});

export const billingHistoryResponse = z.object({
	items: z.array(billingPayment),
});

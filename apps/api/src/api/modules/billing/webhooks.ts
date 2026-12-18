import type { RequestHandler } from "express";
import { config } from "../../../core/config.js";
import { applyDodoEvent, getDodoClient } from "./dodo.js";

/**
 * Verifies Standard Webhooks signatures from Dodo Payments using the raw
 * request body and syncs subscription changes into `organizations.plan`.
 * Mounted before `express.json()` in `app.ts` with `express.raw()`.
 */
export const dodoWebhookHandler: RequestHandler = async (req, res, next) => {
	if (!config.billing.dodoWebhookKey) {
		res.status(503).json({ error: "billing_not_configured" });
		return;
	}

	const rawBody = Buffer.isBuffer(req.body)
		? req.body.toString("utf8")
		: typeof req.body === "string"
			? req.body
			: "";

	const headers = {
		"webhook-id": String(req.headers["webhook-id"] ?? ""),
		"webhook-signature": String(req.headers["webhook-signature"] ?? ""),
		"webhook-timestamp": String(req.headers["webhook-timestamp"] ?? ""),
	};

	let event: ReturnType<ReturnType<typeof getDodoClient>["webhooks"]["unwrap"]>;
	try {
		const dodo = getDodoClient();
		event = dodo.webhooks.unwrap(rawBody, {
			headers,
			key: config.billing.dodoWebhookKey,
		});
	} catch {
		res.status(400).json({ error: "invalid_webhook_signature" });
		return;
	}

	try {
		await applyDodoEvent(event);
		res.status(200).json({ received: true });
	} catch (err) {
		next(err);
	}
};

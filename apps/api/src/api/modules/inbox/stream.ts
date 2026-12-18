import type { z } from "zod";
import { assertCanOpenSse } from "../../../core/limits.js";
import { openSse, sseRetryMs } from "../../../realtime/sse.js";
import type { EndUserAuth } from "../../http/auth-context.js";
import { getHub } from "../../realtime.js";
import * as inbox from "./queries.js";
import type { streamQuery } from "./schemas.js";

const CATCH_UP_LIMIT = 100;

/**
 * GET /v1/inbox/stream: Server-Sent Events for one end user.
 *
 * - `notification` (id = notification id): a new notification.
 * - `counts`: { unread, unseen }, sent on connect and after every change.
 *
 * After a reconnect the browser sends Last-Event-ID; anything newer is replayed
 * first. The connection registers before catching up, so an event that lands in
 * between can arrive twice. Clients dedupe by id.
 */
export async function streamInbox({
	auth,
	query,
	req,
	res,
}: {
	auth: EndUserAuth;
	query: z.output<typeof streamQuery>;
	req: Parameters<typeof openSse>[0];
	res: Parameters<typeof openSse>[1];
}) {
	const lastEventId = req.get("last-event-id") ?? query.since;
	const hub = getHub(req);
	await assertCanOpenSse(
		auth.organizationId,
		hub.connectionsForOrg(auth.organizationId),
	);
	const sse = openSse(req, res, { retryMs: sseRetryMs(hub.size) });
	hub.add(auth, sse);

	if (lastEventId) {
		for (const item of await inbox.itemsAfter(
			auth,
			lastEventId,
			CATCH_UP_LIMIT,
		)) {
			sse.send({ event: "notification", id: item.id, data: item });
		}
	}
	sse.send({ event: "counts", data: await inbox.counts(auth) });
}

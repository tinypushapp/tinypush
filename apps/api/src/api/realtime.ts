import type { Request } from "express";
import { type HubObserver, RealtimeHub } from "../realtime/hub.js";
import * as inbox from "./modules/inbox/queries.js";

export type InboxHub = RealtimeHub<inbox.InboxItem, inbox.InboxCounts>;

/** A hub whose loaders are the inbox queries. One per API process. */
export const createInboxHub = (observer?: HubObserver): InboxHub =>
	new RealtimeHub(
		{
			notifications: inbox.itemsByIds,
			counts: inbox.counts,
			broadcastItems: inbox.broadcastItems,
			countsByUser: inbox.countsByUser,
		},
		observer,
	);

/** The hub of the app serving this request (see createApp). */
export const getHub = (req: Request): InboxHub =>
	req.app.locals.hub as InboxHub;

import type { z } from "zod";
import { db } from "../../../core/db/index.js";
import { publish } from "../../../core/events.js";
import {
	type ApiKeyAuth,
	type EndUserAuth,
	first,
} from "../../http/auth-context.js";
import { toPage } from "../../http/pagination.js";
import { signEndUserToken } from "../auth/jwt.js";
import * as inbox from "./queries.js";
import type {
	inboxParams,
	inboxQuery,
	markAllBody,
	tokenBody,
	updateBody,
} from "./schemas.js";

/** Tells this user's other tabs and devices to re-sync. Delivered on commit. */
const announceChange = (auth: EndUserAuth) =>
	publish(db, {
		type: "inbox.changed",
		projectId: auth.projectId,
		userId: auth.userId,
	});

// ---------- issued by the customer's backend (API key)

export async function createEndUserToken({
	auth,
	body,
}: {
	auth: ApiKeyAuth;
	body: z.output<typeof tokenBody>;
}) {
	const token = await signEndUserToken(
		{ sub: body.userId, org: auth.organizationId, project: auth.projectId },
		body.expiresIn,
	);
	return { token, expiresAt: new Date(Date.now() + body.expiresIn * 1000) };
}

// ---------- used by the end user's browser (end-user token)

export async function listInbox({
	auth,
	query,
}: {
	auth: EndUserAuth;
	query: z.output<typeof inboxQuery>;
}) {
	return toPage(
		await inbox.listItems(auth, { ...query, limit: query.limit + 1 }),
		query.limit,
	);
}

export async function inboxCounts({ auth }: { auth: EndUserAuth }) {
	return inbox.counts(auth);
}

export async function updateInboxItem({
	auth,
	params,
	body,
}: {
	auth: EndUserAuth;
	params: z.output<typeof inboxParams>;
	body: z.output<typeof updateBody>;
}) {
	const item = first(await inbox.updateItem(auth, params.notificationId, body));
	await announceChange(auth);
	return item;
}

export async function markAllInbox({
	auth,
	body,
}: {
	auth: EndUserAuth;
	body: z.output<typeof markAllBody>;
}) {
	const updated = await inbox.markAll(auth, body.action, body.category);
	if (updated > 0) await announceChange(auth);
	return { updated };
}

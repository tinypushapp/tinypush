import { and, eq } from "drizzle-orm";
import type { z } from "zod";
import { db, schema } from "../../../core/db/index.js";
import { publish } from "../../../core/events.js";
import { projectVapid } from "../../../core/vapid.js";
import {
	type ApiKeyAuth,
	type EndUserAuth,
	first,
	type UserAuth,
} from "../../http/auth-context.js";
import { HttpError } from "../../http/errors.js";
import { toPage } from "../../http/pagination.js";
import { signEndUserToken } from "../auth/jwt.js";
import { loadProject } from "../projects/handlers.js";
import type { projectParams } from "../projects/schemas.js";
import * as inbox from "./queries.js";
import type {
	inboxParams,
	inboxQuery,
	markAllBody,
	pushSubscriptionBody,
	pushUnsubscribeBody,
	tokenBody,
	updateBody,
} from "./schemas.js";

const { pushSubscriptions } = schema;

/** Tells this user's other tabs and devices to re-sync. Delivered on commit. */
const announceChange = (auth: EndUserAuth) =>
	publish(db, {
		type: "inbox.changed",
		projectId: auth.projectId,
		userId: auth.userId,
	});

async function issueEndUserToken(
	userId: string,
	organizationId: string,
	projectId: string,
	expiresIn: number,
) {
	const token = await signEndUserToken(
		{ sub: userId, org: organizationId, project: projectId },
		expiresIn,
	);
	return { token, expiresAt: new Date(Date.now() + expiresIn * 1000) };
}

// ---------- issued by the customer's backend (API key)

export async function createEndUserToken({
	auth,
	body,
}: {
	auth: ApiKeyAuth;
	body: z.output<typeof tokenBody>;
}) {
	return issueEndUserToken(
		body.userId,
		auth.organizationId,
		auth.projectId,
		body.expiresIn,
	);
}

// ---------- issued by the dashboard user for the live inbox testbed

export async function createProjectEndUserToken({
	auth,
	params,
	body,
}: {
	auth: UserAuth;
	params: z.output<typeof projectParams>;
	body: z.output<typeof tokenBody>;
}) {
	const project = await loadProject(auth, params.projectId);
	return issueEndUserToken(
		body.userId,
		project.organizationId,
		project.id,
		body.expiresIn,
	);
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

// ---------- web push

export async function getPushConfig({ auth }: { auth: EndUserAuth }) {
	const vapid = await projectVapid(auth.projectId);
	if (!vapid) throw new HttpError(404, "not_found"); // project deleted
	return { publicKey: vapid.publicKey };
}

/** Saves this browser's subscription; a browser that changed user moves to the new one. */
export async function savePushSubscription({
	auth,
	body,
}: {
	auth: EndUserAuth;
	body: z.output<typeof pushSubscriptionBody>;
}) {
	const row = {
		projectId: auth.projectId,
		userId: auth.userId,
		endpoint: body.endpoint,
		p256dh: body.keys.p256dh,
		auth: body.keys.auth,
	};
	await db
		.insert(pushSubscriptions)
		.values(row)
		.onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: row });
}

export async function deletePushSubscription({
	auth,
	body,
}: {
	auth: EndUserAuth;
	body: z.output<typeof pushUnsubscribeBody>;
}) {
	await db
		.delete(pushSubscriptions)
		.where(
			and(
				eq(pushSubscriptions.projectId, auth.projectId),
				eq(pushSubscriptions.userId, auth.userId),
				eq(pushSubscriptions.endpoint, body.endpoint),
			),
		);
}

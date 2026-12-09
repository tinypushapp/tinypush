import { and, eq, inArray } from "drizzle-orm";
import type { Task } from "graphile-worker";
import { sendNotification, WebPushError } from "web-push";
import { config } from "../../core/config.js";
import { db, schema } from "../../core/db/index.js";
import { jobs } from "../../core/jobs.js";
import { projectVapid } from "../../core/vapid.js";

const { notifications: n, pushSubscriptions: ps } = schema;

/** Sends in parallel, this many at a time. */
const CONCURRENCY = 50;
/** Seconds the push service keeps a push for an offline browser. */
const TTL = 24 * 3600;

const str = (v: unknown) => (typeof v === "string" ? v : undefined);

/** What sw.js expects: { title, body?, data? }. */
function toPushMessage(row: {
	id: string;
	category: string | null;
	payload: unknown;
}) {
	const p = (row.payload ?? {}) as Record<string, unknown>;
	return JSON.stringify({
		title: str(p.title) ?? "New notification",
		body: str(p.body),
		data: { notificationId: row.id, category: row.category, url: str(p.url) },
	});
}

/**
 * Sends each notification to every push subscription of its user. Failures are
 * logged and never thrown: a retry would re-send to the browsers that already
 * got it. Subscriptions the push service reports gone (404/410) are deleted.
 */
export const sendWebPush: Task = async (rawPayload, helpers) => {
	const { projectId, notificationIds } = jobs.send_web_push.parse(rawPayload);
	const keys = await projectVapid(projectId);
	if (!keys) return; // project deleted
	const vapid = { subject: config.vapidSubject, ...keys };

	const rows = await db
		.select({
			id: n.id,
			userId: n.userId,
			category: n.category,
			payload: n.payload,
		})
		.from(n)
		.where(and(eq(n.projectId, projectId), inArray(n.id, notificationIds)));
	if (rows.length === 0) return;

	const subs = await db
		.select()
		.from(ps)
		.where(
			and(
				eq(ps.projectId, projectId),
				inArray(ps.userId, [...new Set(rows.map((r) => r.userId))]),
			),
		);
	const subsByUser = Map.groupBy(subs, (s) => s.userId);

	const sends = rows.flatMap((row) =>
		(subsByUser.get(row.userId) ?? []).map((sub) => ({
			sub,
			body: toPushMessage(row),
		})),
	);

	const gone = new Set<string>();
	let sent = 0;
	let failed = 0;
	for (let i = 0; i < sends.length; i += CONCURRENCY) {
		await Promise.all(
			sends.slice(i, i + CONCURRENCY).map(async ({ sub, body }) => {
				try {
					await sendNotification(
						{
							endpoint: sub.endpoint,
							keys: { p256dh: sub.p256dh, auth: sub.auth },
						},
						body,
						{ vapidDetails: vapid, TTL },
					);
					sent++;
				} catch (e) {
					if (
						e instanceof WebPushError &&
						(e.statusCode === 404 || e.statusCode === 410)
					) {
						gone.add(sub.id);
					} else {
						failed++;
						const detail =
							e instanceof WebPushError
								? `${e.statusCode} ${e.body}`.trim()
								: e instanceof Error
									? e.message
									: String(e);
						helpers.logger.warn(
							`push to ${new URL(sub.endpoint).host} failed: ${detail}`,
						);
					}
				}
			}),
		);
	}

	if (gone.size > 0) {
		await db.delete(ps).where(inArray(ps.id, [...gone]));
	}
	helpers.logger.info(
		`web push: ${sent} sent, ${failed} failed, ${gone.size} expired subscription(s) removed`,
	);
};

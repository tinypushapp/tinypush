import { count, eq } from "drizzle-orm";
import type { Task } from "graphile-worker";
import { config } from "../../core/config.js";
import { db, schema } from "../../core/db/index.js";
import { jobs, type SignupMethod } from "../../core/jobs.js";

const { users } = schema;

const VIA: Record<SignupMethod, string> = {
	email: "Email",
	google: "Google",
	github: "GitHub",
	invitation: "Team invitation",
};

/**
 * Posts a new account to Discord. Discord is a third party, so the message has
 * no name or email address, only a link to the admin console, which does.
 */
export const announceSignup: Task = async (payload) => {
	const { userId, via } = jobs.announce_signup.parse(payload);
	if (!config.discordWebhookUrl) return;
	const user = await db.query.users.findFirst({
		columns: { createdAt: true },
		where: eq(users.id, userId),
	});
	if (!user) return; // deleted meanwhile
	const [total] = await db.select({ users: count() }).from(users);

	const res = await fetch(config.discordWebhookUrl, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({
			embeds: [
				{
					title: "New sign-up",
					url: new URL("/admin/users", config.appUrl).toString(),
					color: 0xff6700,
					fields: [
						{ name: "Signed up with", value: VIA[via], inline: true },
						{
							name: "Total accounts",
							value: (total?.users ?? 0).toLocaleString("en"),
							inline: true,
						},
						{ name: "User ID", value: `\`${userId}\`` },
					],
					footer: { text: config.alertEnv },
					timestamp: user.createdAt.toISOString(),
				},
			],
			allowed_mentions: { parse: [] },
		}),
		signal: AbortSignal.timeout(10_000),
	});
	// Throwing retries the job later, which also waits out a rate limit.
	if (!res.ok) throw new Error(`discord answered ${res.status}`);
};

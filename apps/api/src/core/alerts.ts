import { hostname } from "node:os";
import { config } from "./config.js";

/** The same alert (first line) is sent at most once per window... */
const DEDUPE_MS = 5 * 60_000;
/** ...and at most this many alerts per hour, so an error loop can't flood the channel. */
const MAX_PER_HOUR = 30;
const MAX_DETAIL = 1_800;

/**
 * Posts error-level logs to a Discord webhook. Best-effort: failures are
 * written to stderr (bypassing console, so they can't alert themselves).
 */
export class DiscordAlerts {
	private readonly recent = new Map<string, number>();
	private sentThisHour = 0;
	private hourStart = Date.now();
	private suppressed = 0;
	private readonly pending = new Set<Promise<unknown>>();

	constructor(
		private readonly webhookUrl = config.discordWebhookUrl,
		private readonly mentionUserId = config.discordMentionUserId,
	) {}

	get enabled() {
		return !!this.webhookUrl;
	}

	notify(source: string, message: string) {
		if (!this.webhookUrl) return;
		const now = Date.now();
		// Timing and request id differ on every repeat of the same failure.
		const firstLine = (message.split("\n")[0] ?? "")
			.replace(/\b\d+ms\b/, "")
			.replace(/\bid=\S+/, "");
		const key = `${source}:${firstLine}`;
		if (now - (this.recent.get(key) ?? 0) < DEDUPE_MS) return;
		if (now - this.hourStart > 3_600_000) {
			this.hourStart = now;
			this.sentThisHour = 0;
		}
		if (this.sentThisHour >= MAX_PER_HOUR) {
			this.suppressed++;
			return;
		}
		this.recent.set(key, now);
		if (this.recent.size > 1_000) this.recent.clear();
		this.sentThisHour++;

		const suppressedNote = this.suppressed
			? `\n_${this.suppressed} alert(s) suppressed by the hourly cap._`
			: "";
		this.suppressed = 0;
		const detail =
			message.length > MAX_DETAIL
				? `${message.slice(0, MAX_DETAIL)}\n…(truncated)`
				: message;
		const mention = this.mentionUserId ? `<@${this.mentionUserId}> ` : "";
		const body = {
			content: `${mention}🚨 **tinypush ${source}** error on \`${hostname()}\` (${config.alertEnv})${suppressedNote}`,
			embeds: [
				{
					description: `\`\`\`\n${detail.replaceAll("```", "ˋˋˋ")}\n\`\`\``,
					color: 0xdc2626,
					timestamp: new Date().toISOString(),
				},
			],
			allowed_mentions: {
				users: this.mentionUserId ? [this.mentionUserId] : [],
			},
		};
		const sent = fetch(this.webhookUrl, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(body),
			signal: AbortSignal.timeout(5_000),
		})
			.then((r) => {
				if (!r.ok)
					process.stderr.write(`alerts: discord answered ${r.status}\n`);
			})
			.catch((e) => process.stderr.write(`alerts: discord failed: ${e}\n`))
			.finally(() => this.pending.delete(sent));
		this.pending.add(sent);
	}

	/** Waits (bounded) for alerts in flight, e.g. before a crashing process exits. */
	async drain(timeoutMs = 3_000) {
		if (!this.pending.size) return;
		await Promise.race([
			Promise.allSettled([...this.pending]),
			new Promise((r) => setTimeout(r, timeoutMs).unref()),
		]);
	}
}

export const alerts = new DiscordAlerts();

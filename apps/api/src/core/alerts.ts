import { hostname } from "node:os";
import { config } from "./config.js";

/** The same alert (first line) is sent at most once per window... */
const DEDUPE_MS = 5 * 60_000;
/** ...and at most this many alerts per hour, so an error loop can't flood the channel. */
const MAX_PER_HOUR = 30;
const MAX_DETAIL = 1_800;

const ERROR_NAME = /\b([A-Z]\w*Error|Error)\b/;
const STACK_FRAME = /^\s+at .+(:\d+:\d+\)?|\((<anonymous>|native)\))$/;

/**
 * What an alert may say. Logs of a failure hold customer data: the request
 * body, but also error messages (Drizzle prints a failed query's parameters,
 * Postgres quotes the offending value). Discord is a third party, so this keeps
 * only lines known to be safe and drops the rest, rather than masking fields.
 */
export function alertText(message: string): string {
	const [first = "", ...rest] = message.split("\n");
	const lines = [
		first
			.replace(/ with error '.*$/, "") // graphile-worker's "Failed task"
			.replace(/\b([A-Z]\w*Error|Error): .*$/, "$1"),
	];
	for (const line of rest) {
		if (/^\s+auth: /.test(line)) {
			// End-user ids are chosen by customers and can be email addresses.
			lines.push(line.replace(/endUser .* project /, "endUser project "));
		} else if (
			/^\s+error: [\w.]+$/.test(line) ||
			/^\s+code: '\w+',?$/.test(line) ||
			STACK_FRAME.test(line)
		) {
			lines.push(line);
		} else if (/^\s*(\[cause\]: )?([A-Z]\w*Error|Error)\b/.test(line)) {
			lines.push(line.match(ERROR_NAME)?.[0] ?? "Error");
		}
	}
	return lines.join("\n");
}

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
		const text = alertText(message);
		const detail =
			text.length > MAX_DETAIL
				? `${text.slice(0, MAX_DETAIL)}\n…(truncated)`
				: text;
		const mention = this.mentionUserId ? `<@${this.mentionUserId}> ` : "";
		const body = {
			content: `${mention}🚨 **tinypush ${source}** error on \`${hostname()}\` (${config.alertEnv})${suppressedNote}`,
			embeds: [
				{
					description: `\`\`\`\n${detail.replaceAll("```", "ˋˋˋ")}\n\`\`\``,
					color: 0xdc2626,
					footer: { text: "Messages and request data are only in the logs." },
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

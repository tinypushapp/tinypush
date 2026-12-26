import { tmpdir } from "node:os";
import { z } from "zod";

/** Treats `NAME=` in an env file, as in .env.example, like leaving it out. */
const blankAsUnset = <T extends z.ZodType>(schema: T) =>
	z.preprocess(
		(v) => (typeof v === "string" && v.trim() === "" ? undefined : v),
		schema.optional(),
	);

const optionalEnvString = () => blankAsUnset(z.string().min(1));

/**
 * Turns TRUST_PROXY into an Express "trust proxy" value: a boolean, a hop
 * count, or a trusted-proxy list string (passed through as-is).
 */
const parseTrustProxy = (v: string): boolean | number | string => {
	const t = v.trim();
	if (t === "true") return true;
	if (t === "false") return false;
	return /^\d+$/.test(t) ? Number(t) : t;
};

const schema = z.object({
	PORT: z.coerce.number().default(3000),
	APP_URL: z.string().url().default("http://localhost:5173"),
	EDITION: z.enum(["hosted", "self-hosted"]).optional(),
	DATABASE_URL: z.string().url(),
	JWT_SECRET: z.string().min(32),
	JWT_TTL: z.string().default("7d"),
	GOOGLE_CLIENT_ID: optionalEnvString(),
	GOOGLE_CLIENT_SECRET: optionalEnvString(),
	GITHUB_CLIENT_ID: optionalEnvString(),
	GITHUB_CLIENT_SECRET: optionalEnvString(),
	// Cloudflare Turnstile on signup; the check is skipped when unset.
	TURNSTILE_SECRET_KEY: optionalEnvString(),
	// Outgoing email (sign-up links, password resets) through Resend. Emails are
	// logged instead unless both are set, and APP_URL too: links that go out must
	// not point at its default.
	RESEND_API_KEY: optionalEnvString(),
	// Sender on a domain verified in Resend, e.g. tinypush <noreply@example.com>
	EMAIL_FROM: optionalEnvString(),
	// Comma-separated browser origins allowed to call the API, or * for any.
	// Bearer tokens (no cookies) make * safe; inbox widgets run on customer sites.
	CORS_ORIGINS: z.string().default("*"),
	// Express "trust proxy" setting: how far X-Forwarded-For is believed, which
	// decides req.ip and req.protocol. "true"/"false", a hop count, or a
	// comma-separated list of trusted proxy IPs/subnets (see Express docs).
	// Default true keeps existing deploys working; set it to the proxy you run
	// (e.g. "loopback" or a CIDR) so a direct client can't forge X-Forwarded-For.
	TRUST_PROXY: z.string().default("true"),
	// Only believe Cloudflare's CF-Connecting-IP header when this is on. Off by
	// default: without it, a client that reaches the origin directly could set
	// the header to any value and evade the per-IP rate limit and forge log IPs.
	// Turn it on only when Cloudflare is actually in front (it sets the header).
	TRUST_CF_CONNECTING_IP: z.enum(["true", "false"]).default("false"),
	// Requests per minute per client IP; 0 disables rate limiting.
	RATE_LIMIT_PER_MINUTE: z.coerce
		.number()
		.int()
		.min(0)
		.default(process.env.NODE_ENV === "test" ? 0 : 1200),
	AUTH_RATE_LIMIT_PER_MINUTE: z.coerce
		.number()
		.int()
		.min(0)
		.default(process.env.NODE_ENV === "test" ? 0 : 20),
	// Error alerts and new sign-ups go to this Discord webhook (keep it secret).
	// Neither is sent without it. Alerts can @mention a user id.
	DISCORD_WEBHOOK_URL: blankAsUnset(z.url()),
	DISCORD_MENTION_USER_ID: blankAsUnset(
		z.string().regex(/^\d+$/, "a numeric Discord user id"),
	),
	// Shown in alerts, e.g. production / staging.
	ALERT_ENV: z.string().default("production"),
	LOG_RETENTION_DAYS: z.coerce.number().int().min(1).default(7),
	// Log files roll over past this size (MB), and the oldest files are
	// deleted once the folder exceeds LOG_MAX_TOTAL_MB.
	LOG_MAX_FILE_MB: z.coerce.number().min(1).default(50),
	LOG_MAX_TOTAL_MB: z.coerce.number().min(10).default(500),
	LOG_DIR: z
		.string()
		.default(
			process.env.NODE_ENV === "test"
				? `${tmpdir()}/tinypush-test-logs`
				: "./logs",
		),
	// Capture console output into LOG_DIR for the admin Logs page (off in tests).
	LOG_CAPTURE: z
		.enum(["true", "false"])
		.default(process.env.NODE_ENV === "test" ? "false" : "true"),
	WORKER_CONCURRENCY: z.coerce.number().int().min(1).default(5),
	// 32 random bytes, base64. Encrypts secrets stored in the database
	// (projects' VAPID private keys). Generate: openssl rand -base64 32
	ENCRYPTION_KEY: z
		.string()
		.refine(
			(v) => Buffer.from(v, "base64").length === 32,
			"must be 32 bytes, base64 (openssl rand -base64 32)",
		),
	// Contact for push services about our web pushes: a mailto: address or an
	// https: URL. Apple rejects pushes signed with anything else, including
	// localhost addresses.
	VAPID_SUBJECT: z
		.string()
		.refine(
			(v) =>
				/^mailto:[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) ||
				/^https:\/\/[^\s]+\.[^\s]+/.test(v),
			"must be mailto:you@example.com or an https:// URL you own",
		)
		.refine(
			(v) => !/localhost/i.test(v),
			"must not be a localhost address (Apple rejects it)",
		),
	// Dodo Payments billing (used only when EDITION=hosted).
	DODO_PAYMENTS_API_KEY: optionalEnvString(),
	DODO_PAYMENTS_WEBHOOK_KEY: optionalEnvString(),
	DODO_PAYMENTS_ENVIRONMENT: z
		.enum(["test_mode", "live_mode"])
		.default("test_mode"),
	DODO_PRO_PRODUCT_ID: optionalEnvString(),
	DODO_SCALE_PRODUCT_ID: optionalEnvString(),
	// Usage meter event name. Overage stays unavailable until this is set; the
	// meter must be a Sum over the `units` property.
	DODO_OVERAGE_EVENT_NAME: optionalEnvString(),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
	const lines = parsed.error.issues.map(
		(i) =>
			`  ${i.path.join(".")}: ${process.env[String(i.path[0])] === undefined ? "missing" : i.message}`,
	);
	console.error(
		`Invalid configuration (set these in apps/api/.env, see .env.example):\n${lines.join("\n")}`,
	);
	process.exit(1);
}
const env = parsed.data;

export const config = {
	port: env.PORT,
	appUrl: env.APP_URL,
	edition:
		env.EDITION ??
		(new URL(env.APP_URL).hostname === "tinypush.app" ||
		new URL(env.APP_URL).hostname.endsWith(".tinypush.app")
			? ("hosted" as const)
			: ("self-hosted" as const)),
	databaseUrl: env.DATABASE_URL,
	jwtSecret: new TextEncoder().encode(env.JWT_SECRET),
	jwtTtl: env.JWT_TTL,
	oauth: {
		google:
			env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
				? {
						clientId: env.GOOGLE_CLIENT_ID,
						clientSecret: env.GOOGLE_CLIENT_SECRET,
					}
				: undefined,
		github:
			env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
				? {
						clientId: env.GITHUB_CLIENT_ID,
						clientSecret: env.GITHUB_CLIENT_SECRET,
					}
				: undefined,
	},
	turnstileSecretKey: env.TURNSTILE_SECRET_KEY,
	email:
		env.RESEND_API_KEY && env.EMAIL_FROM && process.env.APP_URL
			? { resendApiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM }
			: undefined,
	workerConcurrency: env.WORKER_CONCURRENCY,
	encryptionKey: Buffer.from(env.ENCRYPTION_KEY, "base64"),
	vapidSubject: env.VAPID_SUBJECT,
	corsOrigins: env.CORS_ORIGINS.split(",")
		.map((o) => o.trim())
		.filter(Boolean),
	trustProxy: parseTrustProxy(env.TRUST_PROXY),
	trustCfConnectingIp: env.TRUST_CF_CONNECTING_IP === "true",
	rateLimitPerMinute: env.RATE_LIMIT_PER_MINUTE,
	authRateLimitPerMinute: env.AUTH_RATE_LIMIT_PER_MINUTE,
	logRetentionDays: env.LOG_RETENTION_DAYS,
	logCapture: env.LOG_CAPTURE === "true",
	logMaxFileBytes: env.LOG_MAX_FILE_MB * 1024 * 1024,
	logMaxTotalBytes: env.LOG_MAX_TOTAL_MB * 1024 * 1024,
	discordWebhookUrl: env.DISCORD_WEBHOOK_URL,
	discordMentionUserId: env.DISCORD_MENTION_USER_ID,
	alertEnv: env.ALERT_ENV,
	logDir: env.LOG_DIR,
	billing: {
		dodoApiKey: env.DODO_PAYMENTS_API_KEY,
		dodoWebhookKey: env.DODO_PAYMENTS_WEBHOOK_KEY,
		dodoEnvironment: env.DODO_PAYMENTS_ENVIRONMENT,
		proProductId: env.DODO_PRO_PRODUCT_ID,
		scaleProductId: env.DODO_SCALE_PRODUCT_ID,
		overageEventName: env.DODO_OVERAGE_EVENT_NAME,
	},
};

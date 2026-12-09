import { z } from "zod";

const schema = z.object({
	PORT: z.coerce.number().default(3000),
	DATABASE_URL: z.string().url(),
	JWT_SECRET: z.string().min(32),
	JWT_TTL: z.string().default("7d"),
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
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
	const lines = parsed.error.issues.map(
		(i) =>
			`  ${i.path.join(".")}: ${i.input === undefined ? "missing" : i.message}`,
	);
	console.error(
		`Invalid configuration (set these in apps/api/.env, see .env.example):\n${lines.join("\n")}`,
	);
	process.exit(1);
}
const env = parsed.data;

export const config = {
	port: env.PORT,
	databaseUrl: env.DATABASE_URL,
	jwtSecret: new TextEncoder().encode(env.JWT_SECRET),
	jwtTtl: env.JWT_TTL,
	workerConcurrency: env.WORKER_CONCURRENCY,
	encryptionKey: Buffer.from(env.ENCRYPTION_KEY, "base64"),
	vapidSubject: env.VAPID_SUBJECT,
};

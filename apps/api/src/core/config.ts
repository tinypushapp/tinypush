import { z } from "zod";

const env = z
	.object({
		PORT: z.coerce.number().default(3000),
		DATABASE_URL: z.string().url(),
		JWT_SECRET: z.string().min(32),
		JWT_TTL: z.string().default("7d"),
		WORKER_CONCURRENCY: z.coerce.number().int().min(1).default(5),
	})
	.parse(process.env);

export const config = {
	port: env.PORT,
	databaseUrl: env.DATABASE_URL,
	jwtSecret: new TextEncoder().encode(env.JWT_SECRET),
	jwtTtl: env.JWT_TTL,
	workerConcurrency: env.WORKER_CONCURRENCY,
};

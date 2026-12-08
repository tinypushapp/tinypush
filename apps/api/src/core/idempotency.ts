import { sql } from "drizzle-orm";
import { schema } from "./db/index.js";

/** How long an idempotency key is remembered. */
export const IDEMPOTENCY_TTL_HOURS = 24;

/** SQL condition: the key's row is past its TTL. Shared by the API (reclaim) and the worker (prune). */
export const idempotencyKeyExpired = sql`${schema.idempotencyKeys.createdAt} < now() - make_interval(hours => ${IDEMPOTENCY_TTL_HOURS})`;

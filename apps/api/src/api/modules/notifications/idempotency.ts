import { and, eq, sql } from "drizzle-orm";
import { type Db, schema } from "../../../core/db/index.js";
import { idempotencyKeyExpired } from "../../../core/idempotency.js";
import { HttpError } from "../../http/errors.js";
import { sha256 } from "../auth/crypto.js";

const { idempotencyKeys: k } = schema;

/** JSON with object keys sorted, so `{a,b}` and `{b,a}` hash the same. */
export function canonicalJson(value: unknown): string {
	if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
	if (value && typeof value === "object") {
		const entries = Object.entries(value)
			.filter(([, v]) => v !== undefined)
			.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
		return `{${entries.map(([key, v]) => `${JSON.stringify(key)}:${canonicalJson(v)}`).join(",")}}`;
	}
	return JSON.stringify(value);
}

export type Claim<T> = { kind: "new" } | { kind: "replay"; response: T };

/**
 * Claims `key` for this project inside the caller's transaction.
 *
 * - New key, or an expired one: claimed (the row is reset) → `new`.
 * - Live key with the same request: → `replay` with the stored response.
 * - Live key with a different request: 422.
 *
 * A concurrent request with the same key blocks on the row lock until the first
 * transaction commits, then sees its stored response.
 */
export async function claimIdempotencyKey<T>(
	tx: Db,
	projectId: string,
	key: string,
	request: unknown,
): Promise<Claim<T>> {
	const requestHash = sha256(canonicalJson(request));
	const claimed = await tx
		.insert(k)
		.values({ projectId, key, requestHash })
		.onConflictDoUpdate({
			target: [k.projectId, k.key],
			set: { requestHash, response: null, createdAt: sql`now()` },
			setWhere: idempotencyKeyExpired,
		})
		.returning({ key: k.key });
	if (claimed.length > 0) return { kind: "new" };

	const [prev] = await tx
		.select({ requestHash: k.requestHash, response: k.response })
		.from(k)
		.where(and(eq(k.projectId, projectId), eq(k.key, key)));
	if (!prev || prev.requestHash !== requestHash)
		throw new HttpError(422, "idempotency_key_reused");
	return { kind: "replay", response: prev.response as T };
}

export async function saveIdempotentResponse(
	tx: Db,
	projectId: string,
	key: string,
	response: unknown,
) {
	await tx
		.update(k)
		.set({ response })
		.where(and(eq(k.projectId, projectId), eq(k.key, key)));
}

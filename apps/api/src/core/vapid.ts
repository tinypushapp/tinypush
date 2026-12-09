import { and, eq, isNull } from "drizzle-orm";
import { generateVAPIDKeys } from "web-push";
import { db, schema } from "./db/index.js";
import { decryptSecret, encryptSecret } from "./secrets.js";

const { projects } = schema;

/** A fresh key pair, as stored on a project row (private key encrypted). */
export function newVapidKeys() {
	const keys = generateVAPIDKeys();
	return {
		vapidPublicKey: keys.publicKey,
		vapidPrivateKey: encryptSecret(keys.privateKey),
	};
}

/**
 * A project's VAPID keys, decrypted; null if the project does not exist.
 * Projects created before per-project keys get theirs here, on first use.
 */
export async function projectVapid(
	projectId: string,
): Promise<{ publicKey: string; privateKey: string } | null> {
	const [row] = await db
		.select({
			publicKey: projects.vapidPublicKey,
			privateKey: projects.vapidPrivateKey,
		})
		.from(projects)
		.where(eq(projects.id, projectId));
	if (!row) return null;
	if (row.publicKey && row.privateKey) {
		return {
			publicKey: row.publicKey,
			privateKey: decryptSecret(row.privateKey),
		};
	}
	// Only fills empty keys, so concurrent callers all end up with the winner's.
	await db
		.update(projects)
		.set(newVapidKeys())
		.where(and(eq(projects.id, projectId), isNull(projects.vapidPublicKey)));
	return projectVapid(projectId);
}

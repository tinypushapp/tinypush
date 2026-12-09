import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { config } from "./config.js";

// AES-256-GCM with ENCRYPTION_KEY. Format: v1.<iv>.<tag>.<ciphertext>, base64url.

export function encryptSecret(plain: string): string {
	const iv = randomBytes(12);
	const cipher = createCipheriv("aes-256-gcm", config.encryptionKey, iv);
	const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
	return ["v1", iv, cipher.getAuthTag(), data]
		.map((p) => (typeof p === "string" ? p : p.toString("base64url")))
		.join(".");
}

export function decryptSecret(stored: string): string {
	const [version, iv, tag, data] = stored.split(".");
	if (version !== "v1" || !iv || !tag || !data)
		throw new Error("unrecognized encrypted secret");
	const decipher = createDecipheriv(
		"aes-256-gcm",
		config.encryptionKey,
		Buffer.from(iv, "base64url"),
	);
	decipher.setAuthTag(Buffer.from(tag, "base64url"));
	return Buffer.concat([
		decipher.update(Buffer.from(data, "base64url")),
		decipher.final(),
	]).toString("utf8");
}

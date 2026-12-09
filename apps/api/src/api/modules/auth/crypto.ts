import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt) as (
	pw: string,
	salt: Buffer,
	len: number,
) => Promise<Buffer>;

// Format: scrypt$<salt b64>$<hash b64>
export async function hashPassword(password: string): Promise<string> {
	const salt = randomBytes(16);
	const hash = await scryptAsync(password, salt, 64);
	return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export async function verifyPassword(
	password: string,
	stored: string,
): Promise<boolean> {
	const [algo, saltB64, hashB64] = stored.split("$");
	if (algo !== "scrypt" || !saltB64 || !hashB64) return false;
	const expected = Buffer.from(hashB64, "base64");
	const actual = await scryptAsync(
		password,
		Buffer.from(saltB64, "base64"),
		expected.length,
	);
	return timingSafeEqual(actual, expected);
}

export const sha256 = (v: string) =>
	createHash("sha256").update(v).digest("hex");

export function generateApiKey() {
	const key = `tp_${randomBytes(24).toString("base64url")}`;
	return { key, prefix: key.slice(0, 11), hash: sha256(key) };
}

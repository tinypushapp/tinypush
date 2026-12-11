import { randomUUID } from "node:crypto";
import type { Request, RequestHandler } from "express";
import { config } from "../../core/config.js";
import type { RequestFailure } from "./errors.js";
import { clientIp } from "./rate-limit.js";

const ALLOWED_HEADERS =
	"Authorization, Content-Type, X-API-Key, Idempotency-Key, Last-Event-ID, X-Request-Id";

/** CORS for browser callers (dashboard, inbox widgets). No cookies are used, so no credentials. */
export const cors: RequestHandler = (req, res, next) => {
	const origin = req.get("origin");
	const anyOrigin = config.corsOrigins.includes("*");
	if (origin && (anyOrigin || config.corsOrigins.includes(origin))) {
		res.setHeader("Access-Control-Allow-Origin", anyOrigin ? "*" : origin);
		if (!anyOrigin) res.vary("Origin");
		res.setHeader(
			"Access-Control-Expose-Headers",
			"RateLimit-Limit, RateLimit-Remaining, RateLimit-Reset, Retry-After, X-Request-Id",
		);
	}
	if (req.method === "OPTIONS") {
		res.setHeader(
			"Access-Control-Allow-Methods",
			"GET, POST, PUT, PATCH, DELETE, OPTIONS",
		);
		res.setHeader("Access-Control-Allow-Headers", ALLOWED_HEADERS);
		res.setHeader("Access-Control-Max-Age", "86400");
		res.status(204).end();
		return;
	}
	next();
};

export const securityHeaders: RequestHandler = (_req, res, next) => {
	res.setHeader("X-Content-Type-Options", "nosniff");
	res.setHeader("Referrer-Policy", "no-referrer");
	res.setHeader("X-Frame-Options", "DENY");
	next();
};

/**
 * API responses are per-user: never shared caches. `no-cache` still lets the
 * browser revalidate with the ETag Express adds, so unchanged data is a 304.
 */
export const privateCaching: RequestHandler = (_req, res, next) => {
	res.setHeader("Cache-Control", "private, no-cache");
	next();
};

/** Slow requests (ms) are logged even when they succeed. */
const SLOW_MS = 1000;
const MAX_FIELD = 2_000;
/** Field names whose values never reach logs. */
const SECRET =
	/pass|token|secret|authorization|api[-_]?key|^key$|p256dh|^auth$|endpoint|cookie/i;

/** Copies `value` with secret-looking fields masked, for logging. */
export function redact(value: unknown, depth = 0): unknown {
	if (depth > 6 || value === null || typeof value !== "object") return value;
	if (Array.isArray(value)) {
		const shown = value.slice(0, 20).map((v) => redact(v, depth + 1));
		return value.length > 20 ? [...shown, `…${value.length - 20} more`] : shown;
	}
	return Object.fromEntries(
		Object.entries(value).map(([k, v]) => [
			k,
			SECRET.test(k) ? "[redacted]" : redact(v, depth + 1),
		]),
	);
}

const compact = (value: unknown) => {
	const text = JSON.stringify(redact(value)) ?? "";
	return text.length > MAX_FIELD ? `${text.slice(0, MAX_FIELD)}…` : text;
};

const describeAuth = (req: Request) => {
	const a = req.auth;
	if (!a) return "none";
	if (a.kind === "user") return `user ${a.userId} org ${a.organizationId}`;
	if (a.kind === "apiKey")
		return `apiKey ${a.apiKeyId} project ${a.projectId} org ${a.organizationId}`;
	return `endUser ${a.userId} project ${a.projectId}`;
};

/**
 * Logs failed, slow and mutating requests (not every poll), for the admin Logs
 * page. Failures include who called, what they sent (secrets redacted) and
 * why it failed; 5xx are logged as errors, which also alert (core/alerts.ts).
 * Every response carries X-Request-Id, so a user can quote it.
 */
export const requestLog: RequestHandler = (req, res, next) => {
	const started = performance.now();
	const requestId = req.get("x-request-id")?.slice(0, 64) || randomUUID();
	res.setHeader("X-Request-Id", requestId);
	res.on("finish", () => {
		const ms = Math.round(performance.now() - started);
		const status = res.statusCode;
		const isMutation = req.method !== "GET" && req.method !== "OPTIONS";
		if (status < 400 && ms < SLOW_MS && !isMutation) return;

		const lines = [
			`${req.method} ${req.path} ${status} ${ms}ms id=${requestId}`,
		];
		if (status >= 400) {
			const failure = res.locals.failure as RequestFailure | undefined;
			lines.push(`  auth: ${describeAuth(req)}`);
			lines.push(`  ip: ${clientIp(req)} ua: ${req.get("user-agent") ?? "-"}`);
			if (failure) {
				lines.push(`  error: ${failure.code}`);
				if (failure.issues) lines.push(`  issues: ${compact(failure.issues)}`);
			}
			if (Object.keys(req.query).length)
				lines.push(`  query: ${compact(req.query)}`);
			if (req.body !== undefined && Object.keys(req.body ?? {}).length)
				lines.push(`  body: ${compact(req.body)}`);
			if (failure?.stack) lines.push(failure.stack);
		}
		const line = lines.join("\n");
		if (status >= 500) console.error(line);
		else if (status >= 400 || ms >= SLOW_MS) console.warn(line);
		else console.log(line);
	});
	next();
};

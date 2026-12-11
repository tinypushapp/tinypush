import type { Request, RequestHandler } from "express";

/** Real client IP behind Cloudflare, else Express's (trust proxy) view. */
export const clientIp = (req: Request) =>
	req.get("cf-connecting-ip") ?? req.ip ?? "unknown";

/**
 * Fixed-window rate limiter, per client IP and process. Good enough to stop
 * brute force and runaway clients; put a shared limiter (Cloudflare) in front
 * for hard guarantees across instances.
 */
export function rateLimit({
	perMinute,
	name,
}: {
	perMinute: number;
	name: string;
}): RequestHandler {
	if (perMinute <= 0) return (_req, _res, next) => next();
	const windowMs = 60_000;
	let windowStart = Date.now();
	let hits = new Map<string, number>();
	return (req, res, next) => {
		const now = Date.now();
		if (now - windowStart >= windowMs) {
			windowStart = now;
			hits = new Map();
		}
		const key = clientIp(req);
		const n = (hits.get(key) ?? 0) + 1;
		hits.set(key, n);
		const reset = Math.ceil((windowStart + windowMs - now) / 1000);
		res.setHeader("RateLimit-Limit", perMinute);
		res.setHeader("RateLimit-Remaining", Math.max(0, perMinute - n));
		res.setHeader("RateLimit-Reset", reset);
		if (n > perMinute) {
			res.setHeader("Retry-After", reset);
			res.status(429).json({ error: "rate_limited", scope: name });
			return;
		}
		next();
	};
}

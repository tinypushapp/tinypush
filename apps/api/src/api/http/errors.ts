import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { LimitExceededError } from "../../core/limits.js";

export class HttpError extends Error {
	constructor(
		public status: number,
		message: string,
	) {
		super(message);
	}
}

/** What went wrong, kept on res.locals for the request log (http/middleware.ts). */
export interface RequestFailure {
	code: string;
	issues?: unknown;
	stack?: string;
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
	const fail = (status: number, failure: RequestFailure, body: object) => {
		res.locals.failure = failure;
		return res.status(status).json(body);
	};
	if (err instanceof ZodError) {
		const issues = err.issues.map((i) => ({
			path: i.path.join("."),
			message: i.message,
		}));
		return fail(
			400,
			{ code: "validation_error", issues },
			{ error: "validation_error", issues: err.issues },
		);
	}
	if (err instanceof HttpError || err instanceof LimitExceededError) {
		return fail(err.status, { code: err.message }, { error: err.message });
	}
	// Malformed JSON and oversized bodies from express.json().
	if (err?.type === "entity.parse.failed" || err?.type === "entity.too.large") {
		const status = err.type === "entity.too.large" ? 413 : 400;
		return fail(status, { code: err.type }, { error: err.type });
	}
	// Logged with the request by requestLog, which also alerts.
	return fail(
		500,
		{
			code: "internal_error",
			stack: err instanceof Error ? (err.stack ?? err.message) : String(err),
		},
		{ error: "internal_error" },
	);
};

/** Error thrown by `unwrap` for non-2xx responses. */
export class ApiError extends Error {
	constructor(
		public status: number,
		public code: string,
	) {
		super(code);
	}
}

const messages: Record<string, string> = {
	invalid_credentials: "Wrong email or password.",
	email_taken: "An account with this email already exists.",
	validation_error: "Some fields are invalid.",
	not_found: "Not found.",
	invalid_token: "Your session expired. Please log in again.",
};

export const errorMessage = (e: unknown) =>
	e instanceof ApiError
		? (messages[e.code] ?? e.code)
		: "Something went wrong.";

interface Result<T> {
	data?: T;
	error?: unknown;
	response?: Response;
}

/** Turns an SDK result into data, or throws ApiError. */
export async function unwrap<T>(promise: Promise<Result<T>>): Promise<T> {
	const { data, error, response } = await promise;
	if (error !== undefined || !response?.ok) {
		const code =
			(error as { error?: string } | undefined)?.error ?? "request_failed";
		throw new ApiError(response?.status ?? 0, code);
	}
	return data as T;
}

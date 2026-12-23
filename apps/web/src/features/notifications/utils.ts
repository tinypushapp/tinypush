interface HasPayload {
	payload: unknown;
}

/** Payloads are the customer's own JSON; `title` is only a convention. */
export function notificationTitle({ payload }: HasPayload): string {
	const title = (payload as { title?: unknown } | null)?.title;
	return typeof title === "string" ? title : "";
}

/** Hooks expose `Error | null`, so callers can read `.message` without checks. */
export function toError(e: unknown): Error | null {
	if (e == null) return null;
	return e instanceof Error ? e : new Error(String(e));
}

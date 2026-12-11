/**
 * Smallest uuidv7 created at or after `date`. Ids are time-ordered, so
 * `id >= uuidv7Floor(t)` selects rows created since t using the primary key
 * (or any index on id) instead of a scan on created_at.
 */
export function uuidv7Floor(date: Date): string {
	const hex = Math.max(0, date.getTime()).toString(16).padStart(12, "0");
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-7000-8000-000000000000`;
}

export const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000);

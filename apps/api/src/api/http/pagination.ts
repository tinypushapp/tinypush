import { z } from "zod";

export const pageQuery = z.object({
	cursor: z.uuid().optional().describe("`nextCursor` from the previous page"),
	limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type PageQuery = z.output<typeof pageQuery>;

export const page = <T extends z.ZodType>(item: T) =>
	z.object({ data: z.array(item), nextCursor: z.uuid().nullable() });

/** Turns `limit + 1` rows (newest first, by uuidv7 id) into a page. */
export function toPage<T extends { id: string }>(rows: T[], limit: number) {
	const data = rows.slice(0, limit);
	return {
		data,
		nextCursor: rows.length > limit ? (data.at(-1)?.id ?? null) : null,
	};
}

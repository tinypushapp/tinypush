import type { Sql } from "postgres";
import {
	REALTIME_CHANNEL,
	type RealtimeEvent,
	realtimeEvent,
} from "../core/events.js";

/**
 * Subscribes to realtime events with Postgres LISTEN on a dedicated connection
 * (postgres.js re-listens automatically after reconnecting). Returns `unlisten`.
 */
export async function listenForEvents(
	sql: Sql,
	onEvent: (event: RealtimeEvent) => Promise<void>,
	onError: (error: unknown) => void = console.error,
) {
	const { unlisten } = await sql.listen(REALTIME_CHANNEL, (raw) => {
		const parsed = realtimeEvent.safeParse(safeJson(raw));
		if (!parsed.success)
			return onError(new Error(`bad realtime payload: ${raw.slice(0, 200)}`));
		onEvent(parsed.data).catch(onError);
	});
	return unlisten;
}

const safeJson = (raw: string): unknown => {
	try {
		return JSON.parse(raw);
	} catch {
		return undefined;
	}
};

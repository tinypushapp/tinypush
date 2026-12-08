import { gt, lt, sql } from "drizzle-orm";
import { schema } from "./db/index.js";

/** API instances refresh their rows this often... */
export const PRESENCE_HEARTBEAT_SECONDS = 30;
/** ...and rows not refreshed for this long are treated as gone. */
export const PRESENCE_STALE_SECONDS = 90;

const p = schema.presence;
const cutoff = sql`now() - make_interval(secs => ${PRESENCE_STALE_SECONDS})`;

export const presenceIsLive = gt(p.lastSeenAt, cutoff);
export const presenceIsStale = lt(p.lastSeenAt, cutoff);

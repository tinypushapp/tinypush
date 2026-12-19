import { randomUUID } from "node:crypto";
import type { RealtimeEvent } from "../core/events.js";
import type { SseConnection } from "./sse.js";

export interface Recipient {
	projectId: string;
	userId: string;
	organizationId?: string;
}

type BroadcastEvent = Extract<RealtimeEvent, { type: "broadcast.created" }>;

/** How the hub turns event ids into payloads. Injected by the API, which owns the queries. */
export interface HubLoaders<TNotification extends { id: string }, TCounts> {
	notifications(to: Recipient, ids: string[]): Promise<TNotification[]>;
	counts(to: Recipient): Promise<TCounts>;
	/** Each listed user's copy of a broadcast, by user id. */
	broadcastItems(
		broadcast: BroadcastEvent,
		userIds: string[],
	): Promise<Map<string, TNotification>>;
	/** counts() for many users of one project in one query, by user id. */
	countsByUser(
		projectId: string,
		userIds: string[],
	): Promise<Map<string, TCounts>>;
}

/** Notified as connections open and close (e.g. to record presence). */
export interface HubObserver {
	connected(connectionId: string, to: Recipient): void;
	disconnected(connectionId: string): void;
}

/**
 * Per-process registry of open SSE connections, keyed by (project, user).
 * One user can have many connections (tabs, devices). Events for users with no
 * connection here are ignored: another API process may hold them.
 */
export class RealtimeHub<
	TNotification extends { id: string } = { id: string },
	TCounts = unknown,
> {
	private readonly connections = new Map<string, Set<SseConnection>>();
	private readonly orgCounts = new Map<string, number>();

	constructor(
		private readonly load: HubLoaders<TNotification, TCounts>,
		private readonly observer?: HubObserver,
	) {}

	private static key = ({ projectId, userId }: Recipient) =>
		`${projectId}\u0000${userId}`;

	/** Registers a connection; it unregisters itself when it closes. */
	add(to: Recipient, connection: SseConnection) {
		const key = RealtimeHub.key(to);
		const set = this.connections.get(key) ?? new Set();
		set.add(connection);
		this.connections.set(key, set);
		if (to.organizationId) {
			this.orgCounts.set(
				to.organizationId,
				(this.orgCounts.get(to.organizationId) ?? 0) + 1,
			);
		}
		const connectionId = randomUUID();
		this.observer?.connected(connectionId, to);
		connection.onClose(() => {
			this.observer?.disconnected(connectionId);
			set.delete(connection);
			if (set.size === 0 && this.connections.get(key) === set)
				this.connections.delete(key);
			if (to.organizationId) {
				const next = (this.orgCounts.get(to.organizationId) ?? 1) - 1;
				if (next <= 0) this.orgCounts.delete(to.organizationId);
				else this.orgCounts.set(to.organizationId, next);
			}
		});
	}

	connectionsFor(to: Recipient): number {
		return this.connections.get(RealtimeHub.key(to))?.size ?? 0;
	}

	connectionsForOrg(organizationId: string): number {
		return this.orgCounts.get(organizationId) ?? 0;
	}

	get size(): number {
		let n = 0;
		for (const set of this.connections.values()) n += set.size;
		return n;
	}

	/** Pushes an event to the recipient's local connections, loading data once for all of them. */
	async dispatch(event: RealtimeEvent) {
		if (event.type === "broadcast.created")
			return this.dispatchBroadcast(event);
		const targets = this.connections.get(RealtimeHub.key(event));
		if (!targets?.size) return;

		if (event.type === "notification.created") {
			const rows = await this.load.notifications(event, event.notificationIds);
			for (const row of rows)
				for (const c of targets)
					c.send({ event: "notification", id: row.id, data: row });
		}
		// Counts change with every event type.
		const counts = await this.load.counts(event);
		for (const c of targets) c.send({ event: "counts", data: counts });
	}

	/**
	 * Loads every local user's copy and counts in two queries, however many
	 * users are connected here. Offline users need nothing: their copy is
	 * already stored.
	 */
	private async dispatchBroadcast(event: BroadcastEvent) {
		const prefix = RealtimeHub.key({ projectId: event.projectId, userId: "" });
		const userIds = [...this.connections.keys()]
			.filter((key) => key.startsWith(prefix))
			.map((key) => key.slice(prefix.length));
		if (userIds.length === 0) return;

		const [items, counts] = await Promise.all([
			this.load.broadcastItems(event, userIds),
			this.load.countsByUser(event.projectId, userIds),
		]);
		for (const userId of userIds) {
			const targets = this.connections.get(
				RealtimeHub.key({ projectId: event.projectId, userId }),
			);
			if (!targets) continue; // closed while loading
			const item = items.get(userId);
			const userCounts = counts.get(userId);
			for (const c of targets) {
				if (item) c.send({ event: "notification", id: item.id, data: item });
				if (userCounts) c.send({ event: "counts", data: userCounts });
			}
		}
	}

	/** Ends every stream (on shutdown). Browsers reconnect to another instance. */
	closeAll() {
		for (const set of this.connections.values())
			for (const c of [...set]) c.close();
	}

	/**
	 * Closes all streams in staggered batches over `durationMs` so a planned
	 * restart doesn't trigger a synchronized reconnect burst.
	 */
	async drain(durationMs = 2_000, batches = 10): Promise<void> {
		const all: SseConnection[] = [];
		for (const set of this.connections.values()) all.push(...set);
		if (all.length === 0 || durationMs <= 0 || batches <= 1 || all.length < batches) {
			this.closeAll();
			return;
		}
		const batchSize = Math.ceil(all.length / batches);
		const stepMs = Math.floor(durationMs / batches);
		for (let i = 0; i < all.length; i += batchSize) {
			for (const c of all.slice(i, i + batchSize)) c.close();
			if (i + batchSize < all.length && stepMs > 0) {
				await new Promise((resolve) => setTimeout(resolve, stepMs));
			}
		}
	}
}

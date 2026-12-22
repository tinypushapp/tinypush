import { randomUUID } from "node:crypto";
import type { RealtimeEvent } from "../core/events.js";
import type { SseConnection } from "./sse.js";

export interface Recipient {
	projectId: string;
	userId: string;
}

type ToastEvent = Extract<RealtimeEvent, { type: "toast.created" }>;

/** How the hub turns event ids into payloads. Injected by the API, which owns the queries. */
export interface HubLoaders<TNotification extends { id: string }, TCounts> {
	notifications(to: Recipient, ids: string[]): Promise<TNotification[]>;
	counts(to: Recipient): Promise<TCounts>;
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
		const connectionId = randomUUID();
		this.observer?.connected(connectionId, to);
		connection.onClose(() => {
			this.observer?.disconnected(connectionId);
			set.delete(connection);
			if (set.size === 0 && this.connections.get(key) === set)
				this.connections.delete(key);
		});
	}

	connectionsFor(to: Recipient): number {
		return this.connections.get(RealtimeHub.key(to))?.size ?? 0;
	}

	get size(): number {
		let n = 0;
		for (const set of this.connections.values()) n += set.size;
		return n;
	}

	/** Pushes an event to the recipient's local connections, loading data once for all of them. */
	async dispatch(event: RealtimeEvent) {
		if (event.type === "toast.created") return this.dispatchToast(event);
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
	 * Pushes a toast to every connection of its project.
	 *
	 * Sent without an SSE id: a toast can't be replayed, and its id must not
	 * become the Last-Event-ID that stored notifications catch up from.
	 */
	private dispatchToast({ projectId, toast }: ToastEvent) {
		for (const userId of this.localUserIds(projectId))
			for (const c of this.connections.get(
				RealtimeHub.key({ projectId, userId }),
			) ?? [])
				c.send({ event: "toast", data: toast });
	}

	/** Users of a project with a connection in this process. */
	private localUserIds(projectId: string): string[] {
		const prefix = RealtimeHub.key({ projectId, userId: "" });
		return [...this.connections.keys()]
			.filter((key) => key.startsWith(prefix))
			.map((key) => key.slice(prefix.length));
	}

	/** Ends every stream (on shutdown). Browsers reconnect to another instance. */
	closeAll() {
		for (const set of this.connections.values())
			for (const c of [...set]) c.close();
	}
}

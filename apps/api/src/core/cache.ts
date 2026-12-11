/**
 * Small in-process TTL cache. Each API instance has its own copy, so only
 * cache values where a few seconds of staleness across instances is fine.
 */
export class TtlCache<V> {
	private readonly entries = new Map<string, { value: V; expires: number }>();
	private readonly inflight = new Map<string, Promise<V>>();

	constructor(
		private readonly ttlMs: number,
		private readonly maxEntries = 10_000,
	) {}

	get(key: string): V | undefined {
		const hit = this.entries.get(key);
		if (!hit) return undefined;
		if (hit.expires < Date.now()) {
			this.entries.delete(key);
			return undefined;
		}
		return hit.value;
	}

	set(key: string, value: V) {
		if (this.entries.size >= this.maxEntries) {
			// Map iterates in insertion order: drop the oldest entry.
			const oldest = this.entries.keys().next().value;
			if (oldest !== undefined) this.entries.delete(oldest);
		}
		this.entries.set(key, { value, expires: Date.now() + this.ttlMs });
	}

	delete(key: string) {
		this.entries.delete(key);
	}

	clear() {
		this.entries.clear();
	}

	/** Returns the cached value or loads it once, sharing the load between concurrent callers. */
	async wrap(key: string, load: () => Promise<V>): Promise<V> {
		const hit = this.get(key);
		if (hit !== undefined) return hit;
		const pending = this.inflight.get(key);
		if (pending) return pending;
		const p = load()
			.then((value) => {
				this.set(key, value);
				return value;
			})
			.finally(() => this.inflight.delete(key));
		this.inflight.set(key, p);
		return p;
	}
}

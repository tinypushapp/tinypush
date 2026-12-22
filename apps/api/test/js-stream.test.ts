import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHttp } from "../../../packages/js/src/http.js";
import { createStream } from "../../../packages/js/src/stream.js";

/** Stands in for the browser's EventSource. `fail` is an HTTP error response. */
class FakeEventSource {
	static readonly CLOSED = 2;
	static all: FakeEventSource[] = [];
	readyState = 0;
	onopen?: () => void;
	onerror?: () => void;
	constructor(readonly url: URL) {
		FakeEventSource.all.push(this);
	}
	addEventListener() {}
	close() {
		this.readyState = FakeEventSource.CLOSED;
	}
	fail() {
		this.readyState = FakeEventSource.CLOSED;
		this.onerror?.();
	}
	get token() {
		return this.url.searchParams.get("token");
	}
}

const fetchMock = vi.fn<typeof fetch>();
const getToken = vi.fn(async () => `token-${getToken.mock.calls.length}`);

const start = () => {
	const http = createHttp({ apiUrl: "http://api.test", getToken });
	const stream = createStream(http, "u1");
	stream.subscribe(() => {});
	return stream;
};
const latest = () => FakeEventSource.all.at(-1) as FakeEventSource;

describe("@tinypush/js reconnects", { concurrent: false }, () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.stubGlobal("EventSource", FakeEventSource);
		vi.stubGlobal("BroadcastChannel", undefined); // one connection, no lock
		vi.stubGlobal("location", { href: "http://app.test/" });
		vi.stubGlobal("fetch", fetchMock);
		FakeEventSource.all = [];
	});
	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
		vi.restoreAllMocks();
		fetchMock.mockReset();
		getToken.mockClear();
	});

	it("backs off with jitter and leaves the token endpoint alone during an outage", async () => {
		const down = async () => new Response(null, { status: 502 });
		const triesWith = async (random: number) => {
			vi.spyOn(Math, "random").mockReturnValue(random);
			fetchMock.mockReset().mockImplementation(down);
			const stream = start();
			await vi.advanceTimersByTimeAsync(0);
			const began = Date.now();
			const at: number[] = [];
			fetchMock.mockImplementation(async () => {
				at.push(Date.now() - began);
				return down();
			});
			latest().fail();
			await vi.advanceTimersByTimeAsync(60_000);
			stream.close();
			return at;
		};
		expect((await triesWith(0)).slice(0, 4)).toEqual([500, 1500, 3500, 7500]);
		expect((await triesWith(0.5)).slice(0, 4)).toEqual([
			1000, 3000, 7000, 15000,
		]);
		expect(getToken).toHaveBeenCalledTimes(2); // once per client, at the start
	});

	it("reconnects with the same token once the server is back", async () => {
		const stream = start();
		await vi.advanceTimersByTimeAsync(0);
		fetchMock.mockImplementation(async () => Response.json({}));
		latest().fail();
		await vi.advanceTimersByTimeAsync(2000);
		expect(FakeEventSource.all).toHaveLength(2);
		expect(latest().token).toBe("token-1");
		stream.close();
	});

	it("renews an expired token", async () => {
		const stream = start();
		await vi.advanceTimersByTimeAsync(0);
		fetchMock.mockImplementation(async (_url, init) => {
			const headers = new Headers(init?.headers);
			return headers.get("authorization") === "Bearer token-1"
				? Response.json({ error: "invalid_token" }, { status: 401 })
				: Response.json({});
		});
		latest().fail();
		await vi.advanceTimersByTimeAsync(2000);
		expect(FakeEventSource.all).toHaveLength(2);
		expect(latest().token).toBe("token-2");
		stream.close();
	});
});

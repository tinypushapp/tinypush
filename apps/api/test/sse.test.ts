import { EventEmitter } from "node:events";
import type { Request, Response } from "express";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RealtimeHub } from "../src/realtime/hub.js";
import {
	openSse,
	randomBetween,
	type SseConnection,
	sseRetryMs,
} from "../src/realtime/sse.js";

function mockReqRes() {
	const req = new EventEmitter() as unknown as Request;
	const chunks: string[] = [];
	let ended = false;
	const res = {
		writeHead: vi.fn(),
		write: vi.fn((chunk: string) => {
			chunks.push(chunk);
			return true;
		}),
		end: vi.fn(() => {
			ended = true;
		}),
	} as unknown as Response;
	return { req, res, chunks, isEnded: () => ended };
}

describe("sse jitter & storm protection", () => {
	afterEach(() => {
		vi.useRealTimers();
	});

	it("randomBetween stays within [min, max]", () => {
		expect(randomBetween(3_000, 20_000, () => 0)).toBe(3_000);
		expect(randomBetween(3_000, 20_000, () => 0.999999)).toBe(20_000);
	});

	it("sseRetryMs scales spread with activeConnections and caps at 30s", () => {
		expect(sseRetryMs(0, () => 0)).toBe(3_000);
		expect(sseRetryMs(0, () => 0.999999)).toBe(10_000);
		expect(sseRetryMs(20_000, () => 0.999999)).toBe(30_000);
	});

	it("openSse emits a jittered retry directive when retryMs is omitted", () => {
		const values = new Set<number>();
		for (let i = 0; i < 10; i++) {
			const { req, res, chunks } = mockReqRes();
			const conn = openSse(req, res, { maxAgeMs: 0 });
			const match = /^retry: (\d+)\n\n$/.exec(chunks[0] ?? "");
			expect(match).not.toBeNull();
			const retry = Number(match?.[1]);
			expect(retry).toBeGreaterThanOrEqual(3_000);
			expect(retry).toBeLessThanOrEqual(20_000);
			values.add(retry);
			conn.close();
		}
		expect(values.size).toBeGreaterThan(1);
	});

	it("openSse closes the stream after maxAgeMs", () => {
		vi.useFakeTimers();
		const { req, res, isEnded } = mockReqRes();
		const onClose = vi.fn();
		const conn = openSse(req, res, {
			retryMs: 5_000,
			heartbeatMs: 15_000,
			maxAgeMs: 60_000,
		});
		conn.onClose(onClose);

		vi.advanceTimersByTime(59_999);
		expect(isEnded()).toBe(false);
		expect(onClose).not.toHaveBeenCalled();

		vi.advanceTimersByTime(1);
		expect(isEnded()).toBe(true);
		expect(onClose).toHaveBeenCalledTimes(1);
	});

	it("RealtimeHub tracks open connections per organization", () => {
		const hub = new RealtimeHub({
			notifications: async () => [],
			counts: async () => ({}),
		});
		const closers: (() => void)[] = [];
		const open = (userId: string) =>
			hub.add(
				{ projectId: "p1", userId, organizationId: "org-1" },
				{ send: () => {}, close: () => {}, onClose: (fn) => closers.push(fn) },
			);
		open("a");
		open("b");
		expect(hub.connectionsForOrg("org-1")).toBe(2);
		closers[0]?.();
		expect(hub.connectionsForOrg("org-1")).toBe(1);
		closers[1]?.();
		expect(hub.connectionsForOrg("org-1")).toBe(0);
	});

	it("RealtimeHub.drain closes all connections in staggered batches", async () => {
		vi.useFakeTimers();
		const hub = new RealtimeHub({
			notifications: async () => [],
			counts: async () => ({}),
		});

		let closed = 0;
		for (let i = 0; i < 20; i++) {
			let onClose = () => {};
			const conn: SseConnection = {
				send: () => {},
				close: () => {
					closed++;
					onClose();
				},
				onClose: (fn) => {
					onClose = fn;
				},
			};
			hub.add(
				{ projectId: "00000000-0000-7000-8000-000000000001", userId: `u${i}` },
				conn,
			);
		}

		expect(hub.size).toBe(20);
		const draining = hub.drain(1_000, 5);
		await vi.runAllTimersAsync();
		await draining;

		expect(closed).toBe(20);
		expect(hub.size).toBe(0);
	});
});

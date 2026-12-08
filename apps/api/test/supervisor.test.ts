import { describe, expect, it } from "vitest";
import { supervise } from "../src/worker/supervisor.js";

const node = (code: string) => [process.execPath, "-e", code];
const fast = {
	minDelayMs: 5,
	maxDelayMs: 20,
	healthyAfterMs: 10_000,
	log: () => {},
};

describe("worker supervisor", () => {
	it("restarts a crashing worker, backing off, until the limit", async () => {
		const lines: string[] = [];
		const { done } = supervise(node("process.exit(1)"), {
			...fast,
			maxRestarts: 3,
			log: (l) => lines.push(l),
		});
		expect(await done).toBe(1);
		const delays = lines
			.filter((l) => l.includes("restarting"))
			.map((l) => Number(l.match(/in (\d+)ms/)?.[1]));
		expect(delays).toEqual([5, 10, 20]);
		expect(lines.at(-1)).toMatch(/giving up after 3/);
	});

	it("stop() ends a running worker without restarting it", async () => {
		const lines: string[] = [];
		const { done, stop } = supervise(node("setInterval(() => {}, 1000)"), {
			...fast,
			log: (l) => lines.push(l),
		});
		await new Promise((r) => setTimeout(r, 100));
		stop();
		await done;
		expect(lines).toEqual([]);
	});
});

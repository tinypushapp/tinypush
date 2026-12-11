import { afterEach, describe, expect, vi } from "vitest";
import { redact } from "../src/api/http/middleware.js";
import { DiscordAlerts } from "../src/core/alerts.js";
import { test } from "./helpers/db.js";
import { authed } from "./helpers/fixtures.js";

afterEach(() => vi.restoreAllMocks());

describe("request log", () => {
	test("logs why a request failed, with secrets redacted", async ({ app }) => {
		const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
		const res = await authed(app, "Bearer nope")
			.post("/v1/auth/login")
			.send({ email: "not-an-email", password: "hunter2-secret" });
		expect(res.status).toBe(400);
		expect(res.headers["x-request-id"]).toBeTruthy();

		await vi.waitFor(() => expect(warn).toHaveBeenCalled());
		const line = String(warn.mock.calls.at(-1)?.[0]);
		expect(line).toContain("POST /v1/auth/login 400");
		expect(line).toContain(`id=${res.headers["x-request-id"]}`);
		expect(line).toContain("error: validation_error");
		expect(line).toContain('"path":"email"');
		expect(line).toContain("not-an-email");
		expect(line).not.toContain("hunter2-secret");
	});

	test("redacts nested secret fields", () => {
		expect(
			redact({
				a: { apiKey: "x", token: "y", ok: 1 },
				list: [{ password: "z" }],
			}),
		).toEqual({
			a: { apiKey: "[redacted]", token: "[redacted]", ok: 1 },
			list: [{ password: "[redacted]" }],
		});
	});
});

describe("discord alerts", () => {
	test("mentions the user and dedupes repeats", async () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockResolvedValue(new Response(null, { status: 204 }));
		const alerts = new DiscordAlerts("https://discord.test/hook", "123");
		alerts.notify("api", "GET /x 500 3ms id=a\nboom");
		alerts.notify("api", "GET /x 500 9ms id=b\nboom");
		alerts.notify("worker", "task failed");
		expect(fetchMock).toHaveBeenCalledTimes(2);
		const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body));
		expect(body.content).toContain("<@123>");
		expect(body.allowed_mentions.users).toEqual(["123"]);
	});

	test("is a no-op without a webhook", () => {
		const fetchMock = vi.spyOn(globalThis, "fetch");
		fetchMock.mockClear();
		new DiscordAlerts(undefined, undefined).notify("api", "x");
		expect(fetchMock).not.toHaveBeenCalled();
	});
});

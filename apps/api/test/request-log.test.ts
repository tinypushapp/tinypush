import { afterEach, describe, expect, vi } from "vitest";
import { redact } from "../src/api/http/middleware.js";
import { alertText, DiscordAlerts } from "../src/core/alerts.js";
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

	test("leaves request data and error messages out of a failed request", () => {
		const text = alertText(
			[
				"POST /v1/notifications 500 12ms id=req-1",
				"  auth: apiKey k1 project p1 org o1",
				"  ip: 203.0.113.9 ua: curl/8",
				"  error: internal_error",
				'  query: {"userId":"jane@customer.test"}',
				'  body: {"payload":{"title":"Your test results"}}',
				"Error: Failed query: insert into notifications values ($1)",
				'params: jane@customer.test,{"title":"Your test results"',
				"a second line of customer text}",
				"    at send (/app/dist/handlers.js:10:5)",
			].join("\n"),
		);
		expect(text).toBe(
			[
				"POST /v1/notifications 500 12ms id=req-1",
				"  auth: apiKey k1 project p1 org o1",
				"  error: internal_error",
				"Error",
				"    at send (/app/dist/handlers.js:10:5)",
			].join("\n"),
		);
	});

	test("leaves messages out of worker errors and hides end-user ids", () => {
		expect(
			alertText(
				'[worker] ERROR: Failed task 7 (send_web_push, 3.10ms, attempt 1 of 10) with error \'bad value "jane@customer.test"\':\n  Error: bad value "jane@customer.test"\n      at run (/app/x.js:1:2)',
			),
		).toBe(
			"[worker] ERROR: Failed task 7 (send_web_push, 3.10ms, attempt 1 of 10)\nError\n      at run (/app/x.js:1:2)",
		);
		expect(alertText('worker: uncaught exception TypeError: bad "jane"')).toBe(
			"worker: uncaught exception TypeError",
		);
		expect(
			alertText(
				"GET /x 500 1ms id=a\n  auth: endUser jane@customer.test project p1",
			),
		).toBe("GET /x 500 1ms id=a\n  auth: endUser project p1");
	});

	test("sends only the safe text", () => {
		const fetchMock = vi
			.spyOn(globalThis, "fetch")
			.mockResolvedValue(new Response(null, { status: 204 }));
		fetchMock.mockClear();
		new DiscordAlerts("https://discord.test/hook").notify(
			"api",
			'POST /y 500 1ms id=a\n  body: {"title":"private"}',
		);
		expect(String(fetchMock.mock.calls[0]?.[1]?.body)).not.toContain("private");
	});

	test("is a no-op without a webhook", () => {
		const fetchMock = vi.spyOn(globalThis, "fetch");
		fetchMock.mockClear();
		new DiscordAlerts(undefined, undefined).notify("api", "x");
		expect(fetchMock).not.toHaveBeenCalled();
	});
});

import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import express, { type Express } from "express";
import request from "supertest";
import { afterEach, describe, expect } from "vitest";
import {
	createTinyPush,
	TinyPushError,
} from "../../../packages/node/src/index.js";
import { test } from "./helpers/db.js";
import { withApiKey } from "./helpers/fixtures.js";

const servers: Server[] = [];
afterEach(() => {
	for (const s of servers.splice(0)) s.close();
});

const listen = async (handler: Parameters<typeof createServer>[1]) => {
	const server = createServer(handler);
	servers.push(server);
	await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
	return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
};

const clientFor = async (app: Express) => {
	const { key } = await withApiKey(app);
	return createTinyPush({ apiKey: key, apiUrl: `${await listen(app)}/` });
};

const inbox = async (app: Express, token: string) => {
	const res = await request(app)
		.get("/v1/inbox/notifications")
		.set("authorization", `Bearer ${token}`);
	expect(res.status).toBe(200);
	return res.body.data as { payload: { title: string } }[];
};

/** Answers with each status in turn, then 200s, and counts the requests. */
const flaky = async (statuses: number[]) => {
	const keys: unknown[] = [];
	const url = await listen((req, res) => {
		keys.push(req.headers["idempotency-key"]);
		res.writeHead(statuses[keys.length - 1] ?? 200, {
			"content-type": "application/json",
		});
		res.end(JSON.stringify({ data: [], error: "internal_error" }));
	});
	return { keys, tinypush: createTinyPush({ apiKey: "tp_x", apiUrl: url }) };
};

const message = { userIds: ["u1"], payload: { title: "Hi" } };

// Not concurrent: `servers` is shared by the tests in this file.
describe("@tinypush/node", { concurrent: false }, () => {
	test("sends to a user, who reads it with a token from the handler", async ({
		app,
	}) => {
		const tinypush = await clientFor(app);
		const sent = await tinypush.send(message);
		expect(sent.data).toMatchObject([{ userId: "u1" }]);

		const POST = tinypush.tokenHandler(async () => "u1", { expiresIn: 60 });
		const res = await POST(new Request("https://shop.test/token"));
		expect(res.status).toBe(200);
		expect(res.headers.get("cache-control")).toBe("no-store");
		const { token } = (await res.json()) as { token: string };
		expect(await inbox(app, token)).toMatchObject([
			{ payload: { title: "Hi" } },
		]);
	});

	test("the Express handler works, and refuses signed-out users", async ({
		app,
	}) => {
		const tinypush = await clientFor(app);
		await tinypush.send({ ...message, userIds: ["7"] });
		const shop = express();
		shop.post(
			"/token",
			tinypush.expressTokenHandler((req: express.Request) =>
				req.get("x-user") ? Number(req.get("x-user")) : null,
			),
		);
		const res = await request(shop).post("/token").set("x-user", "7");
		expect(await inbox(app, res.body.token)).toHaveLength(1);

		const signedOut = await request(shop).post("/token");
		expect(signedOut.status).toBe(401);
		expect(signedOut.body).toEqual({ error: "unauthenticated" });
	});

	test("an idempotency key notifies once", async ({ app }) => {
		const tinypush = await clientFor(app);
		const once = { idempotencyKey: "order-1" };
		const first = await tinypush.send(message, once);
		expect(await tinypush.send(message, once)).toEqual(first);
	});

	test("broadcasts", async ({ app }) => {
		const tinypush = await clientFor(app);
		const res = await tinypush.broadcast({ payload: { title: "New version" } });
		expect(res).toEqual({ recipients: 0 });
	});

	test("reports the API's error code and fields", async ({ app }) => {
		const tinypush = await clientFor(app);
		const error = await tinypush
			.send({ ...message, userIds: [] })
			.catch((e: unknown) => e);
		expect(error).toBeInstanceOf(TinyPushError);
		expect(error).toMatchObject({ status: 400, code: "validation_error" });
		expect((error as TinyPushError).issues).toBeTruthy();
	});

	test("retries server errors only when a repeat is safe", async () => {
		const keyed = await flaky([500, 503]);
		await keyed.tinypush.send(message, { idempotencyKey: "k" });
		expect(keyed.keys).toEqual(["k", "k", "k"]);

		const unkeyed = await flaky([500]);
		await expect(unkeyed.tinypush.send(message)).rejects.toThrow("(500)");
		expect(unkeyed.keys).toHaveLength(1);

		const refused = await flaky([429]);
		await expect(
			refused.tinypush.send(message, { idempotencyKey: "k" }),
		).rejects.toMatchObject({ status: 429 });
		expect(refused.keys).toHaveLength(1);
	});

	test("says so when the server can't be reached", async () => {
		const tinypush = createTinyPush({
			apiKey: "tp_x",
			apiUrl: "http://127.0.0.1:1",
		});
		await expect(tinypush.send(message)).rejects.toMatchObject({
			status: 0,
			code: "network_error",
		});
	});

	test("needs an API key", () => {
		expect(() => createTinyPush({ apiKey: "" })).toThrow("TINYPUSH_API_KEY");
	});
});

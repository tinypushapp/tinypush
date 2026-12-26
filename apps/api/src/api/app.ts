import { Scalar } from "@scalar/express-api-reference";
import express, { Router } from "express";
import { config } from "../core/config.js";
import { type Db, dbContext, rootDb } from "../core/db/index.js";
import { errorHandler } from "./http/errors.js";
import {
	cors,
	privateCaching,
	requestLog,
	securityHeaders,
} from "./http/middleware.js";
import { buildOpenApi } from "./http/openapi.js";
import { rateLimit } from "./http/rate-limit.js";
import { mountRoutes } from "./http/route.js";
import { dodoWebhookHandler } from "./modules/billing/webhooks.js";
import { createInboxHub, type InboxHub } from "./realtime.js";
import { routes } from "./routes.js";

/** Full spec, used to generate @tinypush/sdk (the dashboard needs admin calls). */
export const openApiDocument = buildOpenApi(routes);
/** Public spec served at /docs: admin endpoints are internal and stay out of it. */
const publicOpenApiDocument = buildOpenApi(
	routes.filter((r) => r.auth !== "admin"),
);

export interface AppOptions {
	/** Database handle for every request. Tests pass a transaction. */
	db?: Db;
	/** Realtime hub for SSE. Defaults to a fresh one; server.ts feeds it from LISTEN. */
	hub?: InboxHub;
}

export const createApp = ({
	db = rootDb,
	hub = createInboxHub(),
}: AppOptions = {}) => {
	const app = express();
	app.disable("x-powered-by");
	// Behind Cloudflare / a load balancer: req.ip comes from X-Forwarded-For.
	// Configurable so a directly-exposed origin need not trust every hop.
	app.set("trust proxy", config.trustProxy);
	app.locals.hub = hub;
	app.use(securityHeaders, cors, requestLog);
	app.use((_req, _res, next) => dbContext.run(db, next));
	app.use(
		"/v1/auth",
		rateLimit({ perMinute: config.authRateLimitPerMinute, name: "auth" }),
	);
	app.use(
		"/v1",
		rateLimit({ perMinute: config.rateLimitPerMinute, name: "global" }),
		privateCaching,
	);
	// Raw body required for Dodo Standard Webhooks signature verification.
	app.post(
		"/v1/billing/webhooks/dodo",
		express.raw({ type: "application/json", limit: "256kb" }),
		dodoWebhookHandler,
	);
	app.use(express.json({ limit: "64kb" }));
	app.get("/healthz", (_req, res) => {
		res.json({ ok: true, connections: hub.size });
	});
	app.get("/openapi.json", (_req, res) => {
		res.json(publicOpenApiDocument);
	});
	app.use("/docs", Scalar({ url: "/openapi.json" }));
	app.use(mountRoutes(Router(), routes));
	app.use(errorHandler);
	return app;
};

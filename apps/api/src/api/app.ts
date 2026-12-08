import { Scalar } from "@scalar/express-api-reference";
import express, { Router } from "express";
import { type Db, dbContext, rootDb } from "../core/db/index.js";
import { errorHandler } from "./http/errors.js";
import { buildOpenApi } from "./http/openapi.js";
import { mountRoutes } from "./http/route.js";
import { createInboxHub, type InboxHub } from "./realtime.js";
import { routes } from "./routes.js";

export const openApiDocument = buildOpenApi(routes);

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
	app.locals.hub = hub;
	app.use((_req, _res, next) => dbContext.run(db, next));
	app.use(express.json({ limit: "64kb" }));
	app.get("/healthz", (_req, res) => {
		res.json({ ok: true, connections: hub.size });
	});
	app.get("/openapi.json", (_req, res) => {
		res.json(openApiDocument);
	});
	app.use("/docs", Scalar({ url: "/openapi.json" }));
	app.use(mountRoutes(Router(), routes));
	app.use(errorHandler);
	return app;
};

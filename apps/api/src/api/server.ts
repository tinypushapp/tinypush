import { config } from "../core/config.js";
import { rootDb, sqlClient } from "../core/db/index.js";
import { InstanceHeartbeat } from "../core/instances.js";
import { LogCapture } from "../core/logs.js";
import { listenForEvents } from "../realtime/listener.js";
import { PresenceTracker } from "../realtime/presence.js";
import { createApp } from "./app.js";
import { createInboxHub } from "./realtime.js";

const logs = new LogCapture("api");
logs.start();
const instance = new InstanceHeartbeat(rootDb, "api");
instance.start();
const presence = new PresenceTracker(rootDb);
presence.start();
const hub = createInboxHub(presence);
const app = createApp({ hub });
const unlisten = await listenForEvents(sqlClient, (event) =>
	hub.dispatch(event),
);

const server = app.listen(config.port, () =>
	console.log(`api listening on :${config.port}`),
);

async function shutdown(signal: string) {
	console.log(`${signal}: draining ${hub.size} stream(s)`);
	await hub.drain(); // staggered close so browsers spread reconnects
	server.close();
	await unlisten();
	await presence.stop();
	await instance.stop();
	await logs.stop();
	await sqlClient.end({ timeout: 5 });
	process.exit(0);
}
process.on("unhandledRejection", (e) =>
	console.error("unhandled rejection", e),
);
process.once("SIGINT", () => void shutdown("SIGINT"));
process.once("SIGTERM", () => void shutdown("SIGTERM"));

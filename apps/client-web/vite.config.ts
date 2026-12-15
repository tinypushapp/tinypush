import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const pkg = (path: string) =>
	fileURLToPath(new URL(`../../packages/${path}`, import.meta.url));

/**
 * Serves @tinypush/js's service worker at /tinypush-sw.js (dev and build), the
 * way an app would copy it in. predev/prebuild build it first.
 */
function tinypushServiceWorker(): Plugin {
	const file = pkg("js/dist/sw.js");
	const read = () => readFileSync(file, "utf8");
	return {
		name: "tinypush-sw",
		configureServer(server) {
			server.middlewares.use("/tinypush-sw.js", (_req, res) => {
				res.setHeader("Content-Type", "text/javascript");
				res.end(read());
			});
		},
		generateBundle() {
			this.emitFile({
				type: "asset",
				fileName: "tinypush-sw.js",
				source: read(),
			});
		},
	};
}

export default defineConfig({
	plugins: [react(), tinypushServiceWorker()],
	resolve: {
		// Use the packages' source so edits to them hot-reload in this demo.
		alias: {
			"@tinypush/js": pkg("js/src/index.ts"),
			"@tinypush/react": pkg("react/src/index.ts"),
			"@tinypush/inbox": pkg("inbox/src/index.ts"),
		},
	},
	server: {
		port: 5174,
		proxy: { "/v1": process.env.VITE_API_URL ?? "http://localhost:3000" },
		// HTTPS tunnels for testing web push on phones (push needs HTTPS).
		allowedHosts: [".ngrok-free.app", ".ngrok.app", ".trycloudflare.com"],
	},
});

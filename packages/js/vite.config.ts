import { defineConfig } from "vite";
import pkg from "./package.json" with { type: "json" };

// Three builds, picked by --mode:
// - default: ESM library for bundlers (dist/index.js)
// - iife:    single <script> for static sites, exposes window.TinyPush (dist/tinypush.js)
// - sw:      service worker script customers importScripts() from their own origin (dist/sw.js)
export default defineConfig(({ mode }) => {
	if (mode === "iife")
		return {
			build: {
				emptyOutDir: false,
				lib: {
					entry: "src/global.ts",
					name: "TinyPush",
					formats: ["iife"],
					fileName: () => "tinypush.js",
				},
			},
		};
	if (mode === "sw")
		return {
			build: {
				emptyOutDir: false,
				lib: {
					entry: "sw/sw.ts",
					formats: ["iife"],
					name: "TinyPushSW",
					fileName: () => "sw.js",
				},
				rollupOptions: {
					// Added after minifying (which strips comments): tells readers what this is.
					output: {
						postBanner: `/*! @tinypush/js ${pkg.version} service worker: shows web push notifications and opens payload.url on click.
 * Load it from a service worker on your own origin, e.g. /tinypush-sw.js:
 *   importScripts("https://cdn.jsdelivr.net/npm/@tinypush/js@${pkg.version}/dist/sw.js");
 * Docs: https://tinypush.app/docs/web-push */`,
					},
				},
			},
		};
	return {
		build: {
			sourcemap: true,
			lib: {
				entry: "src/index.ts",
				formats: ["es"],
				fileName: () => "index.js",
			},
		},
	};
});

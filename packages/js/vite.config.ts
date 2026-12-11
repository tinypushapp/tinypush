import { defineConfig } from "vite";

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

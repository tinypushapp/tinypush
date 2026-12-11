import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// default: ESM for bundlers, @tinypush/js left as a dependency (dist/index.js)
// iife:    one <script> with @tinypush/js bundled in; defines <tinypush-inbox>
//          and exposes window.TinyPush (dist/tinypush-inbox.js)
export default defineConfig(({ mode }) =>
	mode === "iife"
		? {
				resolve: {
					alias: {
						"@tinypush/js": fileURLToPath(
							new URL("../js/src/index.ts", import.meta.url),
						),
					},
				},
				build: {
					emptyOutDir: false,
					lib: {
						entry: "src/global.ts",
						name: "TinyPush",
						formats: ["iife"],
						fileName: () => "tinypush-inbox.js",
					},
				},
			}
		: {
				build: {
					sourcemap: true,
					lib: {
						entry: "src/index.ts",
						formats: ["es"],
						fileName: () => "index.js",
					},
					rollupOptions: { external: ["@tinypush/js"] },
				},
			},
);

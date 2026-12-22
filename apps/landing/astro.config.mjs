import { fileURLToPath } from "node:url";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";

const pkg = (path) =>
	fileURLToPath(new URL(`../../packages/${path}`, import.meta.url));

const site = "https://tinypush.app";

export default defineConfig({
	site,
	markdown: {
		shikiConfig: {
			themes: { light: "github-light", dark: "github-dark" },
			defaultColor: false,
			wrap: false,
		},
	},
	redirects: {
		"/docs/api-reference": "https://api.tinypush.app/docs",
	},
	integrations: [mdx(), sitemap({ filter: (page) => !page.endsWith("/404/") })],
	vite: {
		resolve: {
			// The homepage demo runs the packages' source, so deploys don't depend on
			// a prior package build.
			alias: {
				"@tinypush/js": pkg("js/src/index.ts"),
				"@tinypush/inbox": pkg("inbox/src/index.ts"),
			},
		},
		server: {
			allowedHosts: [".ngrok-free.app", ".ngrok.io"],
		},
	},
});

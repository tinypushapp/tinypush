import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";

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
		server: {
			allowedHosts: [".ngrok-free.app", ".ngrok.io"],
		},
	},
});

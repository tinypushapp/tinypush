import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";

const site = "https://tinypush.app";

export default defineConfig({
	site,
	markdown: {
		shikiConfig: { theme: "github-light", wrap: false },
	},
	integrations: [sitemap({ filter: (page) => !page.endsWith("/404/") })],
	vite: {
		server: {
			allowedHosts: [".ngrok-free.app", ".ngrok.io"],
		},
	},
});

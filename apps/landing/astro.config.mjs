import sitemap from "@astrojs/sitemap";
import { defineConfig } from "astro/config";

const site = "https://tinypush.app";

export default defineConfig({
	site,
	integrations: [sitemap({ filter: (page) => !page.endsWith("/404/") })],
	vite: {
		server: {
			allowedHosts: [".ngrok-free.app", ".ngrok.io"],
		},
	},
});

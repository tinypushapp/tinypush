import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [react()],
	server: {
		port: 5174,
		proxy: { "/v1": "https://e885-2405-201-100a-a807-b8fd-883a-3911-c958.ngrok-free.app" },
		// HTTPS tunnels for testing web push on phones (push needs HTTPS).
		allowedHosts: [".ngrok-free.app", ".ngrok.app", ".trycloudflare.com"],
	},
});

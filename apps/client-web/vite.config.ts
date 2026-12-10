import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [react()],
	server: {
		port: 5174,
		proxy: { "/v1": process.env.VITE_API_URL ?? "http://localhost:3000" },
		// HTTPS tunnels for testing web push on phones (push needs HTTPS).
		allowedHosts: [".ngrok-free.app", ".ngrok.app", ".trycloudflare.com"],
	},
});

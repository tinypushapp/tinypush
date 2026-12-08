import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [react()],
	server: {
		port: 5173,
		// Same-origin API calls in dev; no CORS needed.
		proxy: { "/v1": "http://localhost:3000" },
	},
});

import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [react()],
	server: { port: 5174, proxy: { "/v1": "http://192.168.29.166:3000" } },
});

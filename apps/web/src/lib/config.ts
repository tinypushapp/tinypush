export const API_BASE_URL =
	import.meta.env.VITE_API_URL ?? "http://localhost:3000";

export const DOCS_URL = `${API_BASE_URL}/docs`;

export const CLIENT_DEMO_URL =
	import.meta.env.VITE_CLIENT_WEB_URL ?? "http://localhost:5174";

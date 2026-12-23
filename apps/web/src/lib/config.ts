export const API_BASE_URL =
	import.meta.env.VITE_API_URL ?? "http://localhost:3000";

export const API_REFERENCE_URL = `${API_BASE_URL}/docs`;

export const LANDING_URL =
	import.meta.env.VITE_LANDING_URL ?? "https://tinypush.app";

export const TERMS_URL = `${LANDING_URL}/terms`;
export const PRIVACY_URL = `${LANDING_URL}/privacy`;
export const PRICING_URL = `${LANDING_URL}/pricing`;
export const INTEGRATION_DOCS_URL = `${LANDING_URL}/docs/`;

/** Cloudflare Turnstile site key for signup; unset hides the widget. */
export const TURNSTILE_SITE_KEY: string | undefined =
	import.meta.env.VITE_TURNSTILE_SITE_KEY || undefined;

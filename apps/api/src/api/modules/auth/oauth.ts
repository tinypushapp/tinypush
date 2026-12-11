import type { Request } from "express";
import { config } from "../../../core/config.js";
import { HttpError } from "../../http/errors.js";

export type OAuthProvider = "google" | "github";

export interface OAuthProfile {
	providerAccountId: string;
	email: string;
	name?: string | undefined;
}

interface ProviderSpec {
	authorizeUrl: string;
	tokenUrl: string;
	scope: string;
	extraAuthParams?: Record<string, string>;
	extraTokenParams?: Record<string, string>;
	fetchProfile: (accessToken: string) => Promise<OAuthProfile>;
}

const OAUTH_TIMEOUT_MS = 10_000;

const asRecord = (v: unknown): Record<string, unknown> =>
	typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {};

const nonEmptyString = (v: unknown) =>
	typeof v === "string" && v.trim().length > 0 ? v.trim() : undefined;

async function fetchJson(
	url: string,
	accessToken: string,
	headers: Record<string, string> = {},
): Promise<unknown> {
	const res = await fetch(url, {
		headers: {
			Authorization: `Bearer ${accessToken}`,
			Accept: "application/json",
			...headers,
		},
		signal: AbortSignal.timeout(OAUTH_TIMEOUT_MS),
	});
	if (!res.ok) throw new HttpError(502, "oauth_provider_error");
	return res.json().catch(() => null);
}

const GITHUB_HEADERS = {
	Accept: "application/vnd.github+json",
	"User-Agent": "tinypush",
};

const PROVIDERS: Record<OAuthProvider, ProviderSpec> = {
	google: {
		authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth",
		tokenUrl: "https://oauth2.googleapis.com/token",
		scope: "openid email profile",
		extraAuthParams: { response_type: "code", prompt: "select_account" },
		extraTokenParams: { grant_type: "authorization_code" },
		async fetchProfile(accessToken) {
			const data = asRecord(
				await fetchJson(
					"https://openidconnect.googleapis.com/v1/userinfo",
					accessToken,
				),
			);
			const providerAccountId = nonEmptyString(data.sub);
			const email = nonEmptyString(data.email);
			if (!providerAccountId) throw new HttpError(502, "oauth_provider_error");
			if (!email || data.email_verified !== true) {
				throw new HttpError(400, "oauth_email_unverified");
			}
			return {
				providerAccountId,
				email: email.toLowerCase(),
				name: nonEmptyString(data.name),
			};
		},
	},
	github: {
		authorizeUrl: "https://github.com/login/oauth/authorize",
		tokenUrl: "https://github.com/login/oauth/access_token",
		scope: "read:user user:email",
		async fetchProfile(accessToken) {
			const [rawUser, rawEmails] = await Promise.all([
				fetchJson("https://api.github.com/user", accessToken, GITHUB_HEADERS),
				fetchJson(
					"https://api.github.com/user/emails",
					accessToken,
					GITHUB_HEADERS,
				),
			]);
			const user = asRecord(rawUser);
			const providerAccountId =
				typeof user.id === "number" && Number.isFinite(user.id)
					? String(user.id)
					: nonEmptyString(user.id);
			if (!providerAccountId) throw new HttpError(502, "oauth_provider_error");

			const emails = Array.isArray(rawEmails) ? rawEmails.map(asRecord) : [];
			const verified =
				emails.find((e) => e.verified === true && e.primary === true) ??
				emails.find((e) => e.verified === true);
			const email = nonEmptyString(verified?.email);
			if (!email) throw new HttpError(400, "oauth_email_unverified");

			return {
				providerAccountId,
				email: email.toLowerCase(),
				name: nonEmptyString(user.name) ?? nonEmptyString(user.login),
			};
		},
	},
};

export function getProviderCredentials(provider: OAuthProvider) {
	const creds = config.oauth[provider];
	if (!creds) throw new HttpError(501, "oauth_not_configured");
	return creds;
}

const isAllowedRedirectOrigin = (origin: string, hostname: string): boolean => {
	const defaultOrigin = new URL(config.appUrl).origin;
	if (origin === defaultOrigin) return true;
	if (config.corsOrigins.includes(origin)) return true;
	return (
		config.corsOrigins.includes("*") &&
		(hostname === "localhost" || hostname === "127.0.0.1")
	);
};

export function resolveRedirectUri(redirectUri?: string): string {
	const target =
		redirectUri ?? `${config.appUrl.replace(/\/$/, "")}/auth/callback`;
	let parsed: URL;
	try {
		parsed = new URL(target);
	} catch {
		throw new HttpError(400, "invalid_redirect_uri");
	}
	if (
		(parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
		!isAllowedRedirectOrigin(parsed.origin, parsed.hostname)
	) {
		throw new HttpError(400, "invalid_redirect_uri");
	}
	return parsed.toString();
}

export function buildCallbackUrl(
	req: Request,
	provider: OAuthProvider,
): string {
	const host = req.get("host");
	if (!host) throw new HttpError(400, "missing_host");
	return `${req.protocol}://${host}/v1/auth/oauth/${provider}/callback`;
}

export function buildAuthorizeUrl(
	provider: OAuthProvider,
	params: { callbackUrl: string; state: string },
): string {
	const creds = getProviderCredentials(provider);
	const spec = PROVIDERS[provider];
	const url = new URL(spec.authorizeUrl);
	url.searchParams.set("client_id", creds.clientId);
	url.searchParams.set("redirect_uri", params.callbackUrl);
	url.searchParams.set("scope", spec.scope);
	url.searchParams.set("state", params.state);
	for (const [k, v] of Object.entries(spec.extraAuthParams ?? {})) {
		url.searchParams.set(k, v);
	}
	return url.toString();
}

export async function exchangeCodeForProfile(
	provider: OAuthProvider,
	params: { code: string; callbackUrl: string },
): Promise<OAuthProfile> {
	const creds = getProviderCredentials(provider);
	const spec = PROVIDERS[provider];

	const tokenBody = new URLSearchParams({
		client_id: creds.clientId,
		client_secret: creds.clientSecret,
		code: params.code,
		redirect_uri: params.callbackUrl,
		...spec.extraTokenParams,
	});
	const tokenRes = await fetch(spec.tokenUrl, {
		method: "POST",
		headers: {
			"Content-Type": "application/x-www-form-urlencoded",
			Accept: "application/json",
		},
		body: tokenBody,
		signal: AbortSignal.timeout(OAUTH_TIMEOUT_MS),
	});
	if (!tokenRes.ok) throw new HttpError(502, "oauth_provider_error");

	const tokenJson = asRecord(await tokenRes.json().catch(() => null));
	const accessToken = nonEmptyString(tokenJson.access_token);
	if (!accessToken) throw new HttpError(502, "oauth_provider_error");

	return spec.fetchProfile(accessToken);
}

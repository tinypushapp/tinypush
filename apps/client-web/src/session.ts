/**
 * Demo-only session. In a real app the API key stays on your backend, which
 * calls POST /v1/end-user-tokens and hands the browser only the token.
 */
export interface Session {
	apiKey: string;
	userId: string;
}

const KEY = "tinypush.client-demo";

export const loadSession = (): Session | null => {
	const raw = sessionStorage.getItem(KEY);
	if (!raw) return null;
	const { apiKey, userId } = JSON.parse(raw) as Session;
	return apiKey && userId ? { apiKey, userId } : null;
};
export const saveSession = (s: Session) =>
	sessionStorage.setItem(KEY, JSON.stringify(s));
export const clearSession = () => sessionStorage.removeItem(KEY);

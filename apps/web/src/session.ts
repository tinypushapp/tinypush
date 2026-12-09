const KEY = "tinypush.token";

export const session = {
	get: () => localStorage.getItem(KEY),
	set: (token: string) => localStorage.setItem(KEY, token),
	clear: () => localStorage.removeItem(KEY),
};

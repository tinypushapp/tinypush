export type ThemePreference = "system" | "light" | "dark";

/** Also read by the inline script in index.html, which applies it before first paint. */
export const THEME_KEY = "tinypush.theme";

const media = () => window.matchMedia("(prefers-color-scheme: dark)");

export function readThemePreference(): ThemePreference {
	const v = localStorage.getItem(THEME_KEY);
	return v === "light" || v === "dark" ? v : "system";
}

export function applyTheme(pref: ThemePreference) {
	const isDark = pref === "dark" || (pref === "system" && media().matches);
	document.documentElement.dataset.theme = isDark ? "dark" : "light";
}

export function saveThemePreference(pref: ThemePreference) {
	if (pref === "system") localStorage.removeItem(THEME_KEY);
	else localStorage.setItem(THEME_KEY, pref);
	applyTheme(pref);
}

/** Follows OS changes while the preference is "system". Returns an unsubscribe. */
export function watchSystemTheme(onChange: () => void) {
	const m = media();
	m.addEventListener("change", onChange);
	return () => m.removeEventListener("change", onChange);
}

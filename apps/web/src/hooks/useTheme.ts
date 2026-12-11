import { useEffect, useState } from "react";
import {
	applyTheme,
	readThemePreference,
	saveThemePreference,
	type ThemePreference,
	watchSystemTheme,
} from "../lib/theme.ts";

export function useTheme() {
	const [preference, setPreference] =
		useState<ThemePreference>(readThemePreference);

	useEffect(() => {
		if (preference !== "system") return;
		return watchSystemTheme(() => applyTheme("system"));
	}, [preference]);

	return {
		preference,
		setPreference: (pref: ThemePreference) => {
			saveThemePreference(pref);
			setPreference(pref);
		},
	};
}

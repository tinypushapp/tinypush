import { useTheme } from "../../hooks/useTheme.ts";
import type { ThemePreference } from "../../lib/theme.ts";

const OPTIONS: { value: ThemePreference; label: string; icon: string }[] = [
	{
		value: "system",
		label: "System",
		icon: "M4 5h16v11H4zM8 20h8M12 16v4",
	},
	{
		value: "light",
		label: "Light",
		icon: "M12 4V2M12 22v-2M4.93 4.93 3.51 3.51M20.49 20.49l-1.42-1.42M4 12H2M22 12h-2M4.93 19.07l-1.42 1.42M20.49 3.51l-1.42 1.42M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
	},
	{
		value: "dark",
		label: "Dark",
		icon: "M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z",
	},
];

/** System / Light / Dark switch. */
export function ThemeToggle() {
	const { preference, setPreference } = useTheme();
	return (
		<fieldset className="tp-theme-toggle" aria-label="Color theme">
			{OPTIONS.map((o) => (
				<button
					key={o.value}
					type="button"
					className={`tp-theme-btn ${preference === o.value ? "is-active" : ""}`}
					aria-pressed={preference === o.value}
					title={`${o.label} theme`}
					onClick={() => setPreference(o.value)}
				>
					<svg
						width="14"
						height="14"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						strokeWidth="1.8"
						strokeLinecap="round"
						strokeLinejoin="round"
						aria-hidden="true"
					>
						<path d={o.icon} />
					</svg>
				</button>
			))}
		</fieldset>
	);
}

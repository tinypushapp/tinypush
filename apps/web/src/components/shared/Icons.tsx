/** 24×24 stroke icons. Each string is one <path>. */
const PATHS = {
	home: "M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z",
	projects: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
	overview: "M4 20V10M10 20V4M16 20v-7M21 20H3",
	bell: "M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0",
	users:
		"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
	play: "M6 4l14 8-14 8z",
	key: "M15.5 7.5 19 4M21 2l-2 2 3 3-3.5 3.5-3-3M11.4 11.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8L15.5 7.5",
	sliders:
		"M4 6h10M18 6h2M4 12h2M10 12h10M4 18h8M16 18h4M16 4v4M8 10v4M14 16v4",
	building:
		"M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M2 21h20M8 7h4M8 11h4M8 15h4",
	activity: "M22 12h-4l-3 9L9 3l-3 9H2",
	shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
	terminal: "M4 17l6-6-6-6M12 19h8",
	doc: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M16 13H8M16 17H8",
	send: "M22 2 11 13M22 2l-7 20-4-9-9-4z",
	plus: "M12 5v14M5 12h14",
	check: "M20 6 9 17l-5-5",
	close: "M18 6 6 18M6 6l12 12",
	search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16M21 21l-4.35-4.35",
	menu: "M3 6h18M3 12h18M3 18h18",
	panel:
		"M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 3v18",
	refresh: "M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6",
	chevronDown: "M6 9l6 6 6-6",
	chevronRight: "M9 6l6 6-6 6",
	chevronsUpDown: "M7 15l5 5 5-5M7 9l5-5 5 5",
	external: "M7 17 17 7M8 7h9v9",
} as const;

export type IconName = keyof typeof PATHS;

interface IconProps {
	name: IconName;
	size?: number;
	className?: string;
}

export function Icon({ name, size = 16, className }: IconProps) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.8"
			strokeLinecap="round"
			strokeLinejoin="round"
			className={className}
			aria-hidden="true"
		>
			<path d={PATHS[name]} />
		</svg>
	);
}

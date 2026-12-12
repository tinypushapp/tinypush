interface IconProps {
	size?: number;
}

interface RefreshIconProps extends IconProps {
	spinning?: boolean;
}

export function RefreshIcon({ size = 18, spinning = false }: RefreshIconProps) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			className={spinning ? "tp-icon-spin" : undefined}
			aria-hidden="true"
		>
			<path d="M21 12a9 9 0 1 1-2.64-6.36" />
			<polyline points="21 3 21 9 15 9" />
		</svg>
	);
}

export function CloseIcon({ size = 17 }: IconProps) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			<line x1="18" y1="6" x2="6" y2="18" />
			<line x1="6" y1="6" x2="18" y2="18" />
		</svg>
	);
}

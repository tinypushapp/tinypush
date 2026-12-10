import { useState } from "react";

interface CopyCodeProps {
	value: string;
	fullWidth?: boolean;
}

export function CopyIcon({ copied }: { copied: boolean }) {
	if (copied) {
		return (
			<svg
				width="14"
				height="14"
				viewBox="0 0 24 24"
				fill="none"
				stroke="#16a34a"
				strokeWidth="2.2"
				strokeLinecap="round"
				strokeLinejoin="round"
				aria-hidden="true"
			>
				<polyline points="20 6 9 17 4 12" />
			</svg>
		);
	}

	return (
		<svg
			width="14"
			height="14"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.9"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			<rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
			<path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
		</svg>
	);
}

export function CopyCode({ value, fullWidth = false }: CopyCodeProps) {
	const [copied, setCopied] = useState(false);

	async function handleCopy() {
		await navigator.clipboard.writeText(value);
		setCopied(true);
		setTimeout(() => setCopied(false), 1500);
	}

	return (
		<div
			className="tp-copy-box"
			style={
				fullWidth
					? { display: "flex", justifyContent: "space-between" }
					: undefined
			}
		>
			<code title={value}>{value}</code>
			<button
				type="button"
				className="tp-btn tp-btn-ghost tp-btn-sm"
				onClick={handleCopy}
				aria-label={copied ? "Copied" : "Copy to clipboard"}
				title={copied ? "Copied" : "Copy"}
				style={{ width: 28, padding: 0 }}
			>
				<CopyIcon copied={copied} />
			</button>
		</div>
	);
}

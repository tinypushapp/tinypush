import type { GetSystemHealthResponse } from "@tinypush/sdk";

export type HealthStatus = GetSystemHealthResponse["status"] | "unknown";

export const STATUS_LABELS: Record<HealthStatus, string> = {
	ok: "Healthy",
	warn: "Needs a look",
	down: "Down",
	unknown: "Unknown",
};

export function formatAgo(iso: string | null): string {
	if (!iso) return "never";
	const seconds = Math.max(
		0,
		Math.round((Date.now() - new Date(iso).getTime()) / 1000),
	);
	if (seconds < 60) return `${seconds}s ago`;
	if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
	if (seconds < 86_400) {
		return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m ago`;
	}
	return `${Math.floor(seconds / 86_400)}d ago`;
}

export function formatDuration(seconds: number): string {
	if (seconds < 60) return `${seconds}s`;
	if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
	return `${Math.floor(seconds / 3600)}h`;
}

export function pluralize(count: number, word: string): string {
	return `${count} ${word}${count === 1 ? "" : "s"}`;
}

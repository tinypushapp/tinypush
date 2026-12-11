import type { InboxItem } from "@tinypush/js";

type Child = Node | string | null | false | undefined;
type Attrs = Record<
	string,
	string | boolean | ((e: Event) => void) | undefined
>;

/** Creates an element. Text is always set as text, never parsed as HTML. */
export function h(
	tag: string,
	attrs: Attrs = {},
	...children: Child[]
): HTMLElement {
	const el = document.createElement(tag);
	for (const [k, v] of Object.entries(attrs)) {
		if (v === undefined || v === false) continue;
		if (typeof v === "function")
			el.addEventListener(k.slice(2).toLowerCase(), v);
		else el.setAttribute(k, v === true ? "" : v);
	}
	for (const c of children) if (c) el.append(c);
	return el;
}

export const BELL_SVG =
	'<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M12 22a2.5 2.5 0 0 0 2.45-2h-4.9A2.5 2.5 0 0 0 12 22Zm7-6V11a7 7 0 0 0-5.5-6.84V3.5a1.5 1.5 0 0 0-3 0v.66A7 7 0 0 0 5 11v5l-2 2v1h18v-1l-2-2Z"/></svg>';

/** A string field of the notification payload, e.g. title, body or url. */
export function field(item: InboxItem, key: string): string {
	const v = (item.payload as Record<string, unknown> | null)?.[key];
	return typeof v === "string" ? v : "";
}

/** The payload's url, if it is an http(s) link (never javascript: and friends). */
export function safeUrl(item: InboxItem): string | null {
	const raw = field(item, "url");
	if (!raw) return null;
	try {
		const url = new URL(raw, location.href);
		return url.protocol === "http:" || url.protocol === "https:"
			? url.href
			: null;
	} catch {
		return null;
	}
}

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

export function timeAgo(iso: string): string {
	const s = Math.round((new Date(iso).getTime() - Date.now()) / 1000);
	if (s > -60) return rtf.format(0, "second");
	if (s > -3600) return rtf.format(Math.round(s / 60), "minute");
	if (s > -86400) return rtf.format(Math.round(s / 3600), "hour");
	if (s > -604800) return rtf.format(Math.round(s / 86400), "day");
	return new Date(iso).toLocaleDateString();
}

import type { TinyPushInbox } from "@tinypush/inbox";
import type { InboxItem } from "@tinypush/js";
import { type CSSProperties, createElement, useEffect, useRef } from "react";
import { useTinyPush } from "./context";

export interface InboxProps {
	/** "popover" (default): a bell that opens the panel. "inline": the panel alone. */
	mode?: "popover" | "inline";
	/** Only show notifications in this category. */
	category?: string;
	/** Page size. */
	limit?: number;
	/** Panel title. Default "Notifications". */
	heading?: string;
	/** Which edge the popover lines up with. Default "right". */
	align?: "left" | "right";
	/**
	 * Called when "Open" is clicked on an expanded notification (shown when its
	 * payload has a url). Pass it to route with your router; without it, the
	 * browser follows payload.url.
	 */
	onSelect?: (item: InboxItem) => void;
	className?: string;
	style?: CSSProperties;
}

/**
 * The prebuilt notification bell and inbox (<tinypush-inbox>), wired to the
 * client from <TinyPushProvider>. Safe with server rendering: the element is
 * loaded in the browser only.
 *
 * ```tsx
 * <Inbox />
 * <Inbox mode="inline" onSelect={(n) => navigate(n.payload.url)} />
 * ```
 */
export function Inbox({
	mode,
	category,
	limit,
	heading,
	align,
	onSelect,
	className,
	style,
}: InboxProps) {
	const tp = useTinyPush();
	const ref = useRef<TinyPushInbox>(null);
	const onSelectRef = useRef(onSelect);
	onSelectRef.current = onSelect;

	useEffect(() => {
		let active = true;
		// Loaded here, not imported at the top, so server rendering never runs it.
		import("@tinypush/inbox").then(() => {
			if (active && ref.current) ref.current.client = tp;
		});
		return () => {
			active = false;
		};
	}, [tp]);

	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		const listener = (e: Event) => {
			const handler = onSelectRef.current;
			if (!handler) return;
			e.preventDefault(); // we route the click, not the browser
			handler((e as CustomEvent<{ item: InboxItem }>).detail.item);
		};
		el.addEventListener("tinypush-select", listener);
		return () => el.removeEventListener("tinypush-select", listener);
	}, []);

	return createElement("tinypush-inbox", {
		ref,
		mode,
		category,
		limit: limit === undefined ? undefined : String(limit),
		heading,
		align,
		className,
		style,
	});
}

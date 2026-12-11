import { useEffect, useRef } from "react";

const SCRIPT_SRC =
	"https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface TurnstileApi {
	render(
		container: HTMLElement,
		options: { sitekey: string; theme?: "auto" | "light" | "dark" },
	): string;
	reset(widgetId: string): void;
	remove(widgetId: string): void;
}

declare global {
	interface Window {
		turnstile?: TurnstileApi;
	}
}

let scriptPromise: Promise<TurnstileApi> | undefined;

function loadTurnstile(): Promise<TurnstileApi> {
	scriptPromise ??= new Promise((resolve, reject) => {
		const script = document.createElement("script");
		script.src = SCRIPT_SRC;
		script.async = true;
		script.onload = () =>
			window.turnstile
				? resolve(window.turnstile)
				: reject(new Error("Turnstile failed to load"));
		script.onerror = () => {
			scriptPromise = undefined; // allow a retry on the next mount
			reject(new Error("Turnstile failed to load"));
		};
		document.head.appendChild(script);
	});
	return scriptPromise;
}

interface TurnstileWidgetProps {
	siteKey: string;
	/** Changing this value resets the widget: tokens are single-use. */
	resetSignal?: unknown;
}

/**
 * Cloudflare Turnstile challenge. Place inside a <form>: the widget adds a
 * hidden `cf-turnstile-response` field holding the token.
 */
export function TurnstileWidget({
	siteKey,
	resetSignal,
}: TurnstileWidgetProps) {
	const containerRef = useRef<HTMLDivElement>(null);
	const widgetIdRef = useRef<string | undefined>(undefined);

	useEffect(() => {
		let isCancelled = false;
		loadTurnstile()
			.then((turnstile) => {
				if (isCancelled || !containerRef.current) return;
				widgetIdRef.current = turnstile.render(containerRef.current, {
					sitekey: siteKey,
					theme: "auto",
				});
			})
			// The API rejects the signup with captcha_required, which the form shows.
			.catch((err: unknown) => console.error(err));
		return () => {
			isCancelled = true;
			if (widgetIdRef.current) window.turnstile?.remove(widgetIdRef.current);
			widgetIdRef.current = undefined;
		};
	}, [siteKey]);

	useEffect(() => {
		if (resetSignal && widgetIdRef.current) {
			window.turnstile?.reset(widgetIdRef.current);
		}
	}, [resetSignal]);

	return <div ref={containerRef} className="tp-auth-turnstile" />;
}

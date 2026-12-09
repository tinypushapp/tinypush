// Web Push helpers: register a push subscription and listen for pushes.
// The service worker lives in public/sw.js and is served at /sw.js.

export type PushMessage = {
	title: string;
	body?: string;
	data?: unknown;
};

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
	const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4))
		.replace(/-/g, "+")
		.replace(/_/g, "/");
	const raw = atob(padded);
	const out = new Uint8Array(new ArrayBuffer(raw.length));
	for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
	return out;
}

/**
 * Asks for permission, registers the service worker and subscribes to push.
 * Returns the subscription JSON ({ endpoint, keys: { p256dh, auth } }) to send
 * to the backend, or null if push is unsupported or permission was denied.
 */
export async function registerPush(
	vapidPublicKey: string,
): Promise<PushSubscriptionJSON | null> {
	if (!pushSupported()) return null;

	const permission = await Notification.requestPermission();
	if (permission !== "granted") return null;

	await navigator.serviceWorker.register("/sw.js");
	const registration = await navigator.serviceWorker.ready;

	const subscription =
		(await registration.pushManager.getSubscription()) ??
		(await registration.pushManager.subscribe({
			userVisibleOnly: true,
			applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
		}));

	return subscription.toJSON();
}

/**
 * Calls `handler` for every push the service worker receives while this page
 * is open. Returns an unsubscribe function.
 */
export function onPush(handler: (msg: PushMessage) => void): () => void {
	if (!("serviceWorker" in navigator)) return () => {};
	const listener = (event: MessageEvent) => {
		if (event.data?.type === "push") handler(event.data.payload as PushMessage);
	};
	navigator.serviceWorker.addEventListener("message", listener);
	return () => navigator.serviceWorker.removeEventListener("message", listener);
}

export const pushSupported = () => pushUnsupportedReason() === null;

const isIOS = () =>
	/iPad|iPhone|iPod/.test(navigator.userAgent) ||
	// iPadOS reports itself as a Mac
	(navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

const isStandalone = () =>
	matchMedia("(display-mode: standalone)").matches ||
	(navigator as { standalone?: boolean }).standalone === true;

/** Why web push can't work here, in words for the user; null if it can. */
export function pushUnsupportedReason(): string | null {
	// Service workers (and so push) only exist on HTTPS or localhost.
	if (!window.isSecureContext)
		return "Web push needs HTTPS. This page is served over plain HTTP.";
	// iOS/iPadOS 16.4+ allow push only in a web app opened from the Home Screen.
	if (isIOS() && !isStandalone())
		return "On iPhone and iPad, add this site to your Home Screen (Share, then Add to Home Screen) and open it from there.";
	if (
		!("serviceWorker" in navigator) ||
		!("PushManager" in window) ||
		!("Notification" in window)
	)
		return "This browser does not support web push.";
	return null;
}

/** This browser's current subscription, without prompting; null if none. */
export async function currentPushSubscription(): Promise<PushSubscriptionJSON | null> {
	if (!pushSupported()) return null;
	const registration = await navigator.serviceWorker.getRegistration("/sw.js");
	const subscription = await registration?.pushManager.getSubscription();
	return subscription?.toJSON() ?? null;
}

/** Unsubscribes this browser. Returns the old endpoint (to remove on the backend), or null. */
export async function unregisterPush(): Promise<string | null> {
	if (!pushSupported()) return null;
	const registration = await navigator.serviceWorker.getRegistration("/sw.js");
	const subscription = await registration?.pushManager.getSubscription();
	if (!subscription) return null;
	await subscription.unsubscribe();
	return subscription.endpoint;
}

import type { Http } from "./http";

export interface PushMessage {
	title: string;
	body?: string;
	data?: { notificationId?: string; category?: string | null; url?: string };
}

export type PushState =
	| { supported: false; reason: string }
	| {
			supported: true;
			permission: NotificationPermission;
			subscribed: boolean;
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

const isIOS = () =>
	/iPad|iPhone|iPod/.test(navigator.userAgent) ||
	// iPadOS reports itself as a Mac
	(navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

const isStandalone = () =>
	matchMedia("(display-mode: standalone)").matches ||
	(navigator as { standalone?: boolean }).standalone === true;

/** Why web push can't work here, in words for the user; null if it can. */
export function pushUnsupportedReason(): string | null {
	if (typeof window === "undefined") return "Web push needs a browser.";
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

export function createPush(http: Http, serviceWorkerUrl: string | undefined) {
	const registration = async (register: boolean) => {
		if (!serviceWorkerUrl) return undefined; // nothing registered, nothing subscribed
		if (register) await navigator.serviceWorker.register(serviceWorkerUrl);
		return navigator.serviceWorker.getRegistration(serviceWorkerUrl);
	};

	return {
		/** Whether push can work here, the permission, and whether this browser is subscribed. */
		async state(): Promise<PushState> {
			const reason = pushUnsupportedReason();
			if (reason) return { supported: false, reason };
			const sub = await (
				await registration(false)
			)?.pushManager.getSubscription();
			return {
				supported: true,
				permission: Notification.permission,
				subscribed: !!sub,
			};
		},

		/**
		 * Asks for permission, registers the service worker, subscribes and saves
		 * the subscription. Call it from a user gesture (a click). Returns false if
		 * push is unsupported or permission was denied.
		 */
		async enable(): Promise<boolean> {
			if (pushUnsupportedReason()) return false;
			// Fail before the permission prompt, not after the user said yes.
			if (!serviceWorkerUrl)
				throw new Error("TinyPush: set `serviceWorkerUrl` to use web push");
			if ((await Notification.requestPermission()) !== "granted") return false;

			await registration(true);
			const reg = await navigator.serviceWorker.ready;
			let sub = await reg.pushManager.getSubscription();
			if (!sub) {
				const { publicKey } = await http.request<{ publicKey: string }>(
					"GET",
					"/v1/inbox/push/config",
				);
				sub = await reg.pushManager.subscribe({
					userVisibleOnly: true,
					applicationServerKey: urlBase64ToUint8Array(publicKey),
				});
			}
			await http.request("POST", "/v1/inbox/push/subscriptions", sub.toJSON());
			return true;
		},

		/**
		 * If this browser is already subscribed, saves the subscription for the
		 * current user, so pushes follow whoever is signed in. The client runs it
		 * once on creation; it sends nothing unless a subscription exists.
		 */
		async sync(): Promise<void> {
			if (pushUnsupportedReason()) return;
			const sub = await (
				await registration(false)
			)?.pushManager.getSubscription();
			if (sub)
				await http.request(
					"POST",
					"/v1/inbox/push/subscriptions",
					sub.toJSON(),
				);
		},

		/** Unsubscribes this browser and removes the subscription on the server. */
		async disable(): Promise<void> {
			if (pushUnsupportedReason()) return;
			const sub = await (
				await registration(false)
			)?.pushManager.getSubscription();
			if (!sub) return;
			await sub.unsubscribe();
			await http.request("POST", "/v1/inbox/push/unsubscribe", {
				endpoint: sub.endpoint,
			});
		},

		/** Calls `handler` for each push the service worker receives while this page is open. */
		onMessage(handler: (msg: PushMessage) => void): () => void {
			if (typeof navigator === "undefined" || !("serviceWorker" in navigator))
				return () => {};
			const listener = (event: MessageEvent) => {
				if (event.data?.type === "tinypush:push") handler(event.data.payload);
			};
			navigator.serviceWorker.addEventListener("message", listener);
			return () =>
				navigator.serviceWorker.removeEventListener("message", listener);
		},
	};
}

// TinyPush service worker. A service worker must be served from your own
// origin, so add a file such as /tinypush-sw.js containing:
//
//   importScripts("https://cdn.jsdelivr.net/npm/@tinypush/js/dist/sw.js");
//
// Push payload: { title: string, body?: string, data?: { notificationId, category, url } }

declare const self: ServiceWorkerGlobalScope;

export {};

interface Payload {
	title: string;
	body?: string;
	data?: { url?: string };
}

self.addEventListener("push", (event) => {
	let payload: Payload = { title: "New notification" };
	try {
		payload = event.data ? event.data.json() : payload;
	} catch {
		payload = { title: event.data?.text() ?? payload.title };
	}

	event.waitUntil(
		(async () => {
			const tabs = await self.clients.matchAll({
				type: "window",
				includeUncontrolled: true,
			});
			for (const tab of tabs)
				tab.postMessage({ type: "tinypush:push", payload });
			await self.registration.showNotification(payload.title, {
				body: payload.body,
				data: payload.data,
			});
		})(),
	);
});

self.addEventListener("notificationclick", (event) => {
	event.notification.close();
	const url: string | undefined = event.notification.data?.url;
	event.waitUntil(
		(async () => {
			const tabs = await self.clients.matchAll({
				type: "window",
				includeUncontrolled: true,
			});
			const target = url ? new URL(url, self.location.origin).href : undefined;
			const match = target ? tabs.find((t) => t.url === target) : tabs[0];
			if (match) return match.focus();
			return self.clients.openWindow(target ?? "/");
		})(),
	);
});

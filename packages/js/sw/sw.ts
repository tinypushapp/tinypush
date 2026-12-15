// TinyPush service worker, shipped as dist/sw.js.
//
// Browsers only run a service worker served from your own origin, so apps add
// a one-line file such as /tinypush-sw.js:
//
//   importScripts("https://cdn.jsdelivr.net/npm/@tinypush/js@<version>/dist/sw.js");
//
// (or copy dist/sw.js next to it and importScripts the local copy). An app
// that already has a service worker adds that line to its own worker instead
// of registering a second one: one scope holds only one worker.
//
// What it does:
// - push: shows the notification and forwards it to open tabs
//   (tp.push.onMessage). Payload: { title, body?, data?: { notificationId, category, url } }
// - notificationclick: focuses the tab already showing data.url, else opens it
//   (or focuses any tab of the site when there is no url).
//
// It adds only these two listeners, so it is safe to combine with other code.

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

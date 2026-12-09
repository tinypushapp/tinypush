// Service worker for Web Push. Expects the push payload to be JSON:
// { "title": string, "body"?: string, "data"?: any }

self.addEventListener("push", (event) => {
	let payload = { title: "New notification" };
	try {
		payload = event.data ? event.data.json() : payload;
	} catch {
		payload = { title: event.data?.text() ?? payload.title };
	}

	event.waitUntil(
		(async () => {
			// Forward to any open tabs so onPush() handlers fire.
			const tabs = await self.clients.matchAll({
				type: "window",
				includeUncontrolled: true,
			});
			for (const tab of tabs) tab.postMessage({ type: "push", payload });

			await self.registration.showNotification(payload.title, {
				body: payload.body,
				data: payload.data,
			});
		})(),
	);
});

self.addEventListener("notificationclick", (event) => {
	event.notification.close();
	event.waitUntil(
		(async () => {
			const tabs = await self.clients.matchAll({
				type: "window",
				includeUncontrolled: true,
			});
			if (tabs[0]) return tabs[0].focus();
			return self.clients.openWindow("/");
		})(),
	);
});

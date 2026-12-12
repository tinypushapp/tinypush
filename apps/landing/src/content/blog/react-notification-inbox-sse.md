---

title: "Building a real-time notification inbox in React with tinypush"
description: "How to subscribe to live notifications, deduplicate catch-up replays, and sync unread counts across tabs using EventSource and TanStack Query."
pubDate: 2026-12-12
category: "Guides"
tags: ["react", "sse", "sdk"]
author: "tinypush team"
image: "/blog/react-notification-inbox-sse.jpg"
pinned: false
---

With tinypush, your frontend does not need a WebSocket client library or custom reconnect logic. Because notifications are one-way (server to client) and stream over standard HTTP using **Server-Sent Events (SSE)**, you can build a complete real-time inbox in React with the browser's built-in `EventSource` API.

In this guide, we will walk through how our demo React client subscribes to `/v1/inbox/stream`, handles reconnects, and keeps unread counts in sync across open tabs.

## Subscribing to `/v1/inbox/stream`

`EventSource` connects over HTTP and emits named events. tinypush sends two event types on the stream:

- `counts`: updates the unread badge count directly.
- `notification`: delivers a new notification payload so you can refresh the inbox list and trigger a toast.

```ts
const source = new EventSource(
	`/v1/inbox/stream?token=${encodeURIComponent(token)}`,
);

source.addEventListener("counts", (event) => {
	const counts = JSON.parse(event.data);
	queryClient.setQueryData(["inbox", "count"], counts);
});

source.addEventListener("notification", (event) => {
	const item = JSON.parse(event.data);
	queryClient.invalidateQueries({ queryKey: ["inbox", "list"] });
	onNotification(item);
});
```

## Deduplicating catch-up replays

When a browser tab wakes from sleep or recovers from a network drop, `EventSource` automatically reconnects and sends the `Last-Event-ID` header. tinypush replays any missed notifications from Postgres.

Because a catch-up replay can occasionally overlap with a live event, keep a `Set` of seen notification IDs in your hook so `onNotification` (such as a toast) only fires once per ID:

```ts
const seen = new Set<string>();

source.addEventListener("notification", (event) => {
	const item = JSON.parse(event.data);
	if (seen.has(item.id)) return;
	seen.add(item.id);
	queryClient.invalidateQueries({ queryKey: ["inbox", "list"] });
	onNotification(item);
});
```

## Handling expired tokens on `EventSource.CLOSED`

While `EventSource` retries transient network errors on its own (`readyState === EventSource.CONNECTING`), it stops retrying if the server rejects the connection with an HTTP error such as an expired token (`readyState === EventSource.CLOSED`).

In `source.onerror`, check `source.readyState === EventSource.CLOSED`, fetch a fresh client token, and reopen the stream:

```ts
source.onerror = () => {
	if (source.readyState !== EventSource.CLOSED) return;
	setTimeout(async () => {
		const fresh = await connect(apiKey, userId);
		open(fresh.token);
	}, 1000);
};
```

## Multi-tab sync without extra code

Because every open tab subscribes to `/v1/inbox/stream` and receives `counts` events whenever notification state changes in Postgres, marking a notification as read in one tab automatically updates the unread badge in every other open tab.

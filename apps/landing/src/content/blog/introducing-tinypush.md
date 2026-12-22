---

title: "Store first, push second: why we built tinypush on Postgres and SSE"
description: "How tinypush delivers reliable in-app notifications with one service and Postgres, with no Redis required."
pubDate: 2026-12-12
category: "Architecture"
tags: ["architecture", "postgres", "sse"]
author: "tinypush team"
image: "/blog/introducing-tinypush.jpg"
pinned: true
---

Most notification systems treat real-time delivery as the primary path and persistence as an afterthought. When a WebSocket drops, a mobile browser suspends a background tab, or a server restarts mid-flight, events vanish.

tinypush flips that model: **store first, push second**.

## One transaction, zero lost notifications

When your backend calls `POST /v1/notifications`, tinypush writes the notification row and its delivery state in a single Postgres transaction. The database row _is_ the notification.

```json
{
	"userIds": ["usr_123"],
	"payload": {
		"title": "Deployment succeeded",
		"body": "api-prod is live on v2.4.1",
		"url": "/deployments/dep_89"
	}
}
```

Because persistence happens atomically before any push is attempted, a notification is never "lost in transit." Even if every connected client is offline at the moment you send it, the row is safely stored in Postgres.

## Why SSE instead of WebSockets

WebSockets are built for two-way communication, which makes sense for chat or multiplayer editing. Notifications, however, are **one-way** (server to client).

Using **Server-Sent Events (SSE)** instead of WebSockets keeps things simple:

- **Runs over standard HTTP:** SSE works cleanly with existing HTTP infrastructure, proxies, and load balancers without custom upgrade handshakes.
- **No extra client library required:** Browsers ship with `EventSource` built in, so clients can subscribe with zero third-party dependencies.

### How real-time delivery works

1. Your backend sends `POST /v1/notifications`.
2. Postgres commits the row and notifies the worker via `pg_notify` (powered by `graphile-worker`).
3. The API pushes the event over the open SSE stream to the user's connected browser tabs.

### Reconnects without gaps

If a user's laptop sleeps or their connection drops, `EventSource` automatically reconnects and sends the `Last-Event-ID` header (or `?since=` query parameter). tinypush queries Postgres for any rows created after that checkpoint and replays them in order.

## Multi-tab sync out of the box

Users rarely keep just one tab open. When a user marks a notification as read or archives it in one tab, tinypush updates the state in Postgres and broadcasts the change over SSE so every other open tab updates immediately.

## Headless and opaque by design

tinypush does not lock you into rigid notification templates or one fixed UI.

- **Opaque JSON payloads:** Send any JSON structure your app needs. tinypush stores and streams it without parsing or transforming your schema.
- **Your UI or ours:** Drop in the ready-made [`<tinypush-inbox>`](/docs/sdk/inbox), or use the [React hooks](/docs/sdk/react), the [`@tinypush/js`](/docs/sdk/js) client or the REST API to render bells, toasts and inboxes that match your own design system.
- **Minimal moving parts:** A Node.js API, a background worker and Postgres 18. There is no Redis: Postgres `LISTEN/NOTIFY` carries live updates to every API process.

## Self-hosted or Cloud

You can run tinypush on your own infrastructure with your own Postgres database, or start on the [hosted service](/pricing) with 25,000 free notifications a month and paid plans from $19/month.

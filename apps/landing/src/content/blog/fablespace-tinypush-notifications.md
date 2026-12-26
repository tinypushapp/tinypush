---

title: "How FableSpace moved notifications to tinypush"
description: "How FableSpace replaced a Prisma, Redis pub/sub, and custom WebSocket notification stack across its Express backend and Next.js web app with tinypush."
pubDate: 2026-12-26
category: "Case Study"
tags: ["case-study", "react", "nextjs", "web-push"]
author: "tinypush team"
image: "/blog/fablespace-tinypush-notifications.jpg"
pinned: false
---

Notifications are easy to start building yourself and surprisingly tedious to maintain. In FableSpace, the original notification system spanned a Prisma-backed database service, Redis pub/sub, REST controllers, request validators, and a custom WebSocket client on the web frontend.

To simplify that stack, FableSpace migrated its in-app notifications, real-time delivery, and browser push notifications to **tinypush** across both its backend (`fiction-app-backend`, Express + Prisma) and web app (`fiction-app`, Next.js 15 + React 19).

Instead of routing every inbox read and mark-as-read action through FableSpace's own database, FableSpace now treats the backend strictly as a **trusted event publisher and token issuer**, while the web client talks directly to tinypush using short-lived end-user tokens.

## Architecture overview

The security boundary is straightforward:

- `TINYPUSH_API_KEY` lives **only** in `fiction-app-backend`.
- The web client authenticates against FableSpace as usual, calls `GET /api/v1/notifications/tinypush-token`, and receives a scoped end-user token tied to `req.user.id`.
- The browser then uses that token directly with tinypush (`https://api.tinypush.app` by default, configurable via `TINYPUSH_API_URL` and `NEXT_PUBLIC_TINYPUSH_API_URL`).

```text
fiction-app-backend (Express + Prisma)
  ├─ NotificationHelperService  ──POST /v1/notifications──▶  tinypush API
  └─ GET /api/v1/notifications/tinypush-token
                                ──POST /v1/end-user-tokens─▶ tinypush API
                                                                  ▲
fiction-app (Next.js 15 + React 19)                               │
  ├─ @tinypush/js + @tinypush/react ──────────────────────────────┘
  ├─ TinyPushProvider + hooks
  └─ /tinypush-sw.js (Web Push)
```

## 1. Backend: from notification database to thin publisher

On the backend (`fiction-app-backend`), the migration replaced the legacy notification layer with a lightweight `fetch` wrapper in `src/lib/tinypush.ts`:

- **Removed:** the database-backed `notification.service.ts` and `notification.validator.ts`.
- **Simplified:** `notification.controller.ts` and `notification.routes.ts`.

### Minimal server client

Rather than pulling in an extra server SDK, `src/lib/tinypush.ts` uses a small `fetch`-based client with two methods:

1. `issueEndUserToken(userId)` — calls `POST /v1/end-user-tokens` with the `X-API-Key` header.
2. `sendNotification({ userIds, category, payload })` — calls `POST /v1/notifications` with the `X-API-Key` header.

If `TINYPUSH_API_KEY` or `TINYPUSH_API_URL` is missing, `issueEndUserToken` throws a `503` `AppError`, while `sendNotification` logs a warning and returns `null` so missing configuration doesn't break core app flows. Failed sends are also logged and return `null` instead of throwing.

### One backend route

The entire notification router is now a single authenticated endpoint:

```ts
router.get(
	"/tinypush-token",
	authenticate,
	NotificationController.getTinyPushToken,
);
```

### Keeping existing callers untouched

Every domain service kept calling `NotificationHelperService` without changing its interface. Inside `createAndPublish`:

- A self-notification guard drops events where `actorId === userId`.
- The actor's `{ id, username, image }` is looked up via Prisma.
- `resolveNotificationUrl` attaches a relative deep link (such as `/story/:slug/chapter/:chapterNumber`, `/community/:forumSlug/post/:postSlug`, or `/user/:followerUsername`).
- FableSpace's `NotificationType` maps to tinypush's `category` field, covering 14 types: `like`, `comment`, `chapter_like`, `chapter_comment`, `comment_like`, `reply`, `chapter_reply`, `follow`, `forum_comment`, `forum_reply`, `forum_join`, `chapter`, `donation`, and `system`.
- Bulk chapter-published fan-out (`createBulkChapterNotifications`) sends a single `tinypush.sendNotification` request with the full `recipientIds` array (filtering out the author).

In `fiction-app-backend`, `NotificationHelperService` is invoked from:

- `story.service.ts` (story likes)
- `chapter.service.ts` and `workers/chapter.worker.ts` (bulk chapter notifications)
- `comment.service.ts` (story comments, chapter comments, replies)
- `forum.service.ts` (forum joins, comments, replies)
- `admin-notification.controller.ts` and `admin.controller.ts` (system notifications)

## 2. Web app: `@tinypush/react`, `@tinypush/js`, and Web Push

On the Next.js frontend (`fiction-app`), the integration installed `@tinypush/js` (`^0.1.0-beta.0`) and `@tinypush/react` (`^0.1.0-beta.0`), removed the custom WebSocket client (`src/lib/websocket/notification-client.ts`), and simplified the context and API service layer.

### Client initialization and payload mapping

In `src/lib/tinypush.ts`, FableSpace creates the client with a token callback that calls its own authenticated backend endpoint:

```ts
export function createFableTinyPushClient(userId: string): TinyPush {
	return createTinyPush({
		apiUrl:
			process.env.NEXT_PUBLIC_TINYPUSH_API_URL || "https://api.tinypush.app",
		userId,
		serviceWorkerUrl: "/tinypush-sw.js",
		getToken: () => NotificationService.getTinyPushToken(),
	});
}
```

A small `mapInboxItemToNotification` helper maps tinypush's `InboxItem` (`id`, `category`, `payload`, `readAt`, `createdAt`) onto FableSpace's existing `Notification` type so the existing notification UI could stay intact.

### Bridging into the existing React context

Because the app runs on Next.js, `NotificationProvider` (`src/contexts/notification-context.tsx`) guards against SSR (`typeof window === "undefined"`) and waits until `authLoading` finishes and `user?.id` is present before creating the client.

Inside `TinyPushNotificationBridge`, it maps tinypush's React hooks directly into the existing `NotificationContextValue`:

- `useInbox({ status: "inbox", limit: 20 })` — list items, pagination (`loadMore`), `markRead`, `markAllRead`, and `archive` (wired to `deleteNotification`).
- `useInboxCounts()` — feeds `unreadCount` into the navbar.
- `useConnectionStatus()` — mapped to FableSpace's connection status indicator (`live` → `CONNECTED`, `connecting` → `CONNECTING`, `reconnecting` → `RECONNECTING`, default → `DISCONNECTED`).
- `usePush()` — exposed as `push` controls (`isSupported`, `isSubscribed`, `isPending`, `error`, `enable`, `disable`).

Existing UI consumers — `navbar.tsx`, `connection-status.tsx`, `use-notifications.ts`, `use-unread-notification-count.ts`, and `notification-settings.tsx` — continue reading from `useNotificationContext()`.

### Web Push service worker and CSP

Enabling browser push required two small changes:

1. Adding a one-line service worker at `public/tinypush-sw.js`:

   ```js
   importScripts("https://cdn.jsdelivr.net/npm/@tinypush/js/dist/sw.js");
   ```
2. Adding `https://api.tinypush.app` to `connect-src` in `src/lib/security/headers.ts`, so the Content Security Policy allows direct browser requests to tinypush.

In `src/features/settings/components/notification-settings.tsx`, a **Browser Push Notifications** switch calls `push.enable()` or `push.disable()` based on `push.isSupported`, `push.isSubscribed`, and `push.isPending`, and surfaces `push.error.message` if anything fails.

## Summary

| App                   | Role                                                                                              |
| :-------------------- | :------------------------------------------------------------------------------------------------ |
| `fiction-app-backend` | Publishes notification events and issues short-lived end-user tokens via `X-API-Key`              |
| `fiction-app`         | Renders the real-time inbox and Web Push controls via `@tinypush/react`, `@tinypush/js`, and a SW |

By moving notifications to tinypush, FableSpace retired its Prisma notification service, request validators, Redis pub/sub flow, and custom WebSocket client — while keeping its existing notification UI and domain event triggers intact.

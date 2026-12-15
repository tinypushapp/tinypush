# @tinypush/react

React hooks for [tinypush](https://tinypush.app): the notification inbox, live counts, toasts and web push. The package is built on [`@tinypush/js`](https://tinypush.app/docs/sdk/js) and works with React 18 and 19.

## Install

```sh
npm install @tinypush/react @tinypush/js
```

## Setup

Create the client once, outside render, and provide it to your app:

```tsx
import { createTinyPush } from "@tinypush/js";
import { TinyPushProvider } from "@tinypush/react";

const tp = createTinyPush({
	apiUrl: import.meta.env.VITE_TINYPUSH_API_URL,
	getToken: () => fetch("/api/tinypush-token").then((r) => r.text()),
	serviceWorkerUrl: "/tinypush-sw.js", // only needed for web push
});

export function App() {
	return (
		<TinyPushProvider client={tp}>
			<Routes />
		</TinyPushProvider>
	);
}
```

For every client option, see [`@tinypush/js`](https://tinypush.app/docs/sdk/js#create-a-client).

## Inbox

`useInbox` returns one page of the inbox. Notifications that match the filter are added live, and updates are optimistic: they show at once and roll back if the request fails.

```tsx
import { useInbox } from "@tinypush/react";

function Inbox() {
	const {
		items,
		isLoading,
		error,
		isEmpty,
		reload,
		hasMore,
		loadMore,
		isLoadingMore,
		markRead,
	} = useInbox({ status: "inbox", limit: 20 });

	if (isLoading) return <p>Loading…</p>;
	if (error && items.length === 0)
		return <button onClick={reload}>Retry</button>;
	if (isEmpty) return <p>You're all caught up.</p>;

	return (
		<>
			<ul>
				{items.map((n) => (
					<li key={n.id} onClick={() => markRead(n.id)}>
						{(n.payload as { title: string }).title}
					</li>
				))}
			</ul>
			{hasMore && (
				<button onClick={loadMore} disabled={isLoadingMore}>
					Load more
				</button>
			)}
		</>
	);
}
```

`useInbox(options)` takes `status` (`"inbox"`, `"unread"` or `"archived"`), `category` and `limit`. It returns:

| Field                                     | Description                                     |
| ----------------------------------------- | ----------------------------------------------- |
| `items`                                   | The loaded `InboxItem`s, newest first.          |
| `isLoading` / `isLoadingMore`             | The first page / the next page is loading.      |
| `error`                                   | The last error, or `null`.                      |
| `isEmpty`                                 | The list loaded without error and has no items. |
| `hasMore` / `loadMore()`                  | Pagination.                                     |
| `reload()`                                | Reloads the first page.                         |
| `markRead` / `markUnread` / `archive(id)` | Optimistic single-item updates.                 |
| `update(id, changes)`                     | Sets `seen`, `read` or `archived` on one item.  |
| `markAllRead()` / `markAllSeen()`         | Bulk updates for this list's category.          |

## Badge and toasts

```tsx
import {
	useInboxCounts,
	useNotificationEvents,
	useConnectionStatus,
} from "@tinypush/react";

function Bell() {
	const { unread } = useInboxCounts(); // live
	return <span className="badge">{unread}</span>;
}

function Toasts() {
	useNotificationEvents((item) =>
		toast((item.payload as { title: string }).title),
	);
	return null;
}

function LiveDot() {
	const status = useConnectionStatus(); // "idle" | "connecting" | "live" | "reconnecting"
	return <span data-status={status} />;
}
```

## Web push

`usePush` gives you everything an enable/disable button needs. Nothing is registered until the user clicks it. You also need a service worker file and the `serviceWorkerUrl` option. See [web push setup](https://tinypush.app/docs/sdk/js#web-push).

```tsx
import { usePush } from "@tinypush/react";

function PushToggle() {
	const { state, isSubscribed, isDenied, isPending, error, enable, disable } =
		usePush();

	if (!state) return null; // loading
	if (!state.supported) return <p>{state.reason}</p>;
	if (isDenied)
		return (
			<p>Notifications are blocked. Allow them in your browser settings.</p>
		);

	return (
		<>
			<button disabled={isPending} onClick={isSubscribed ? disable : enable}>
				{isSubscribed ? "Turn off notifications" : "Turn on notifications"}
			</button>
			{error != null && <p role="alert">Couldn't update notifications.</p>}
		</>
	);
}
```

| Field          | Description                                                                                                 |
| -------------- | ----------------------------------------------------------------------------------------------------------- |
| `state`        | `null` while loading, then `{ supported: false, reason }` or `{ supported: true, permission, subscribed }`. |
| `isSupported`  | Push can work in this browser.                                                                              |
| `isSubscribed` | This browser is subscribed.                                                                                 |
| `isDenied`     | The user blocked notifications. Only they can undo it, in browser settings.                                 |
| `isPending`    | `enable` or `disable` is running.                                                                           |
| `error`        | The last error, or `null`.                                                                                  |
| `enable()`     | Call it from a click. Resolves `true` once subscribed.                                                      |
| `disable()`    | Unsubscribes this browser.                                                                                  |

## Hooks

| Hook                             | Description                                     |
| -------------------------------- | ----------------------------------------------- |
| `useInbox(options)`              | A live, paginated inbox list.                   |
| `useInboxCounts()`               | `unread`, `unseen`, `counts` and `error`, live. |
| `useNotificationEvents(handler)` | Calls `handler` for each new notification.      |
| `useConnectionStatus()`          | The live connection status.                     |
| `usePush()`                      | Web push state and enable/disable.              |
| `useTinyPush()`                  | The client itself, for anything else.           |

For a ready-made UI, use [`@tinypush/inbox`](https://tinypush.app/docs/sdk/inbox).

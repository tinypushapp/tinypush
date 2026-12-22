# @tinypush/react

**[Documentation](https://tinypush.app/docs/sdk/react)** · [Guide: show notifications in your app](https://tinypush.app/docs/inbox) · [GitHub](https://github.com/tinypushapp/tinypush/tree/main/packages/react)

React hooks for [tinypush](https://tinypush.app): the notification inbox, live counts, toasts and web push. The package is built on [`@tinypush/js`](https://tinypush.app/docs/sdk/js) and works with React 18 and 19.

## Install

```sh
npm install @tinypush/react @tinypush/js
```

## Setup

Create the client and provide it to your app. If every visitor is the same signed-in user when the page loads, create it once, outside render:

```tsx
import { createTinyPush } from "@tinypush/js";
import { TinyPushProvider } from "@tinypush/react";

const tp = createTinyPush({
	apiUrl: import.meta.env.VITE_TINYPUSH_API_URL,
	getToken: () =>
		fetch("/api/tinypush-token", { method: "POST" }).then((r) => r.text()),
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

### Sign-in, sign-out and switching users

A client belongs to one user. When users sign in and out within the app, create it from the current user with `useMemo`, and render the provider only while someone is signed in:

```tsx
function NotificationsProvider({ user, children }) {
	const client = useMemo(
		() =>
			createTinyPush({
				apiUrl: "https://api.tinypush.app",
				getToken: fetchTinyPushToken,
				userId: user.id,
				serviceWorkerUrl: "/tinypush-sw.js",
			}),
		[user.id],
	);
	return <TinyPushProvider client={client}>{children}</TinyPushProvider>;
}
```

- When the client changes, every hook and `<Inbox />` switches to it, and the old live connection closes. You don't need to call `close()` or remount anything.
- Web push follows the signed-in user: an already subscribed browser moves to the new user automatically. On shared devices, call `tp.push.disable()` on sign-out.

### Your payload type

`item.payload` is typed as `NotificationPayload` (`title`, `body`, `url` and any other keys). If you send your own shape, pass it to the hooks: `useInbox<OrderPayload>()`, `useNotificationEvents<OrderPayload>(...)`, `useTinyPush<OrderPayload>()`. See [TypeScript](https://tinypush.app/docs/sdk/js#typescript).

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
						{n.payload.title}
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

### Prebuilt inbox

Don't want to build the list yourself? Render `<Inbox />` anywhere inside `<TinyPushProvider>`:

```tsx
import { Inbox } from "@tinypush/react";

export function Header() {
	return (
		<nav>
			<Logo />
			<Inbox />
		</nav>
	);
}
```

![The prebuilt inbox: a bell with an unread badge, opened to a list of notifications](https://tinypush.app/screenshots/inbox-popover-light.png)

It has Inbox, Unread and Archived tabs, live updates, mark read or unread, archive, mark all as read, and "load more". It works with server rendering (Next.js, Remix): the UI loads in the browser only.

| Prop                 | Type                        | Default              |
| -------------------- | --------------------------- | -------------------- |
| `mode`               | `"popover"` or `"inline"`   | `"popover"`          |
| `category`           | `string`                    | all categories       |
| `limit`              | `number`                    | server default       |
| `heading`            | `string`                    | `"Notifications"`    |
| `align`              | `"left"` or `"right"`       | `"right"`            |
| `onSelect`           | `(item: InboxItem) => void` | follow `payload.url` |
| `className`, `style` |                             |                      |

Clicking a notification expands it to its full text and marks it read. If it has a `payload.url`, the expanded view has an **Open** button:

![An expanded notification showing its full title and body, with an Open button](https://tinypush.app/screenshots/inbox-expanded-light.png)

**Open** follows the url. To route it with your router instead of a full page load, pass `onSelect`:

```tsx
<Inbox onSelect={(n) => n.payload.url && navigate(n.payload.url)} />;
```

`mode="inline"` renders the panel without the bell, for a notifications page:

![The inbox in inline mode](https://tinypush.app/screenshots/inbox-inline-light.png)

Theme it with CSS variables, for your brand color or a dark page:

```css
tinypush-inbox {
	--tp-accent: #7c3aed;
	--tp-radius: 16px;
}
```

![The inbox with a purple accent](https://tinypush.app/screenshots/inbox-popover-brand.png)

![The inbox themed for a dark page](https://tinypush.app/screenshots/inbox-popover-dark.png)

For every variable, see [Theming](https://tinypush.app/docs/sdk/inbox#theming). Underneath, the component is [`<tinypush-inbox>`](https://tinypush.app/docs/sdk/inbox).

## Badge and toasts

```tsx
import {
	useInboxCounts,
	useNotificationEvents,
	useToastEvents,
	useConnectionStatus,
} from "@tinypush/react";

function Bell() {
	const { unread } = useInboxCounts(); // live
	return <span className="badge">{unread}</span>;
}

function Toasts() {
	useNotificationEvents((item) =>
		toast(item.payload.title ?? "New notification"),
	);
	// Broadcasts to everyone connected: shown once, never in the inbox.
	useToastEvents((t) => toast(t.payload.title ?? "New message"));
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
			{error && <p role="alert">{error.message}</p>}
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
| `error`        | The last error (an `Error`), or `null`.                                                                     |
| `enable()`     | Call it from a click. Resolves `true` once subscribed.                                                      |
| `disable()`    | Unsubscribes this browser.                                                                                  |

## Hooks

| Hook                             | Description                                     |
| -------------------------------- | ----------------------------------------------- |
| `useInbox(options)`              | A live, paginated inbox list.                   |
| `useInboxCounts()`               | `unread`, `unseen`, `counts` and `error`, live. |
| `useNotificationEvents(handler)` | Calls `handler` for each new notification.      |
| `useToastEvents(handler)`        | Calls `handler` for each unstored toast.        |
| `useConnectionStatus()`          | The live connection status.                     |
| `usePush()`                      | Web push state and enable/disable.              |
| `useTinyPush()`                  | The client itself, for anything else.           |

For a ready-made UI, use [`@tinypush/inbox`](https://tinypush.app/docs/sdk/inbox).

# @tinypush/js

The browser client for [tinypush](https://tinypush.app). It covers the notification inbox, live updates and web push. It has no dependencies and needs no framework.

- **Inbox:** list, paginate, mark read or unread, archive, and mark all.
- **Live updates:** new notifications and unread counts arrive as they happen. All open tabs share one connection.
- **Web push:** native browser notifications that work while your site is closed. Push is opt-in: nothing is registered until you call `push.enable()`.

> Using React? Use [`@tinypush/react`](https://tinypush.app/docs/sdk/react). Want a ready-made UI? Use [`@tinypush/inbox`](https://tinypush.app/docs/sdk/inbox).

## Install

```sh
npm install @tinypush/js
```

Without a bundler, load the script from a CDN. It defines a global `TinyPush`:

```html
<script src="https://cdn.jsdelivr.net/npm/@tinypush/js/dist/tinypush.js"></script>
<script>
  const tp = TinyPush.init({ apiUrl: "https://api.tinypush.app", getToken: fetchToken });
</script>
```

## Create a client

```ts
import { createTinyPush } from "@tinypush/js";

const tp = createTinyPush({
	apiUrl: "https://api.tinypush.app",
	getToken: () => fetch("/api/tinypush-token").then((r) => r.text()),
});
```

Create one client per signed-in user, outside any render loop. Nothing comes preconfigured.

| Option             | Type                              | Description                                                                                                             |
| ------------------ | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `apiUrl`           | `string`                          | **Required.** The tinypush API origin.                                                                                  |
| `token`            | `string`                          | An end-user token your page already has.                                                                                |
| `getToken`         | `() => string \| Promise<string>` | Fetches a token from your backend. It is called again whenever the API answers 401, so expired tokens renew themselves. |
| `userId`           | `string`                          | Keeps the connection that tabs share separate for each user. Pass it if one browser can switch accounts.                |
| `serviceWorkerUrl` | `string`                          | Your service worker, such as `"/tinypush-sw.js"`. Needed for web push only.                                             |

### End-user tokens

Your server issues tokens with your project API key (`POST /v1/end-user-tokens`). The API key must never reach the browser. For a server-side example, see [Show notifications in your app](https://tinypush.app/docs/inbox).

## Inbox

```ts
const { data, nextCursor } = await tp.inbox.list({
	status: "unread",
	limit: 20,
});
const next = await tp.inbox.list({ status: "unread", cursor: nextCursor });

await tp.inbox.markRead(id);
await tp.inbox.markUnread(id);
await tp.inbox.archive(id);
await tp.inbox.update(id, { seen: true, read: true });
await tp.inbox.markAll("read"); // "seen" | "read" | "archived", optionally by category

const { unread, unseen } = await tp.inbox.counts();
```

| Method                                    | Returns                             |
| ----------------------------------------- | ----------------------------------- |
| `list(options?)`                          | `{ data: InboxItem[], nextCursor }` |
| `counts()`                                | `{ unread, unseen }`                |
| `update(id, changes)`                     | The updated `InboxItem`             |
| `markRead` / `markUnread` / `archive(id)` | The updated `InboxItem`             |
| `markAll(action, category?)`              | `{ updated: number }`               |
| `createList(options?)`                    | An `InboxList` (see below)          |

`ListOptions` takes `status` (`"inbox"`, `"unread"` or `"archived"`), `category`, `limit` and `cursor`.

### Live list

`createList` keeps one filtered list up to date for you. It loads the first page and inserts matching notifications as they arrive. Updates show at once and are rolled back if the request fails. It works with any UI library:

```ts
const list = tp.inbox.createList({ status: "inbox", limit: 20 });

const unsubscribe = list.subscribe(() => {
	const { items, isLoading, isLoadingMore, error, nextCursor } =
		list.getState();
	render(items);
});

await list.loadMore();
await list.update(id, { read: true });
await list.markAll("read");
```

## Live updates

```ts
const stop = tp.onNotification((item) => showToast(item));
tp.onCounts(({ unread, unseen }) => setBadge(unread));
tp.onStatus((status) => console.log(status)); // "idle" | "connecting" | "live" | "reconnecting"

stop(); // every on* call returns its unsubscribe function
```

The connection opens with the first `on*` subscriber and closes when the last one unsubscribes. When several tabs are open, they elect one leader to hold the connection, and the leader shares events with the others. `tp.status` and `tp.counts` hold the latest values seen.

## Web push

Web push is opt-in on both sides. The browser subscribes only when you call `push.enable()`. A notification is sent as a push only when it is sent with `"webPush": true`. See the [web push guide](https://tinypush.app/docs/web-push).

**1. Serve a service worker.** Browsers require it on your own origin. Create `/tinypush-sw.js`:

```js
importScripts("https://cdn.jsdelivr.net/npm/@tinypush/js/dist/sw.js");
```

**2. Pass `serviceWorkerUrl: "/tinypush-sw.js"`** to `createTinyPush`.

**3. Add an enable/disable control.** Call `enable()` from a click, because browsers only show the permission prompt after a user action:

```ts
const state = await tp.push.state();
// { supported: false, reason } or { supported: true, permission, subscribed }

button.onclick = async () => {
	if (state.supported && state.subscribed) await tp.push.disable();
	else if (!(await tp.push.enable()))
		alert("Notifications are blocked or unsupported");
};
```

| Method               | Description                                                                                                                                              |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `state()`            | Whether push works here, the permission and whether this browser is subscribed.                                                                          |
| `enable()`           | Asks for permission, registers the worker, subscribes and saves the subscription. Resolves `false` if push is unsupported or the user denied permission. |
| `disable()`          | Unsubscribes this browser and removes the subscription on the server.                                                                                    |
| `onMessage(handler)` | Calls `handler` for pushes that arrive while the page is open. Returns an unsubscribe function.                                                          |

`pushUnsupportedReason()` explains, in words you can show users, why push can't work here, or returns `null` if it can. The reasons are: not on HTTPS, iPhone or iPad without adding the site to the Home Screen, and browsers that don't support push.

Clicking a push notification focuses an open tab, or opens `payload.url` if the notification has one.

## Errors

Failed requests reject with a `TinyPushError` that has `status` (HTTP) and `code` (the API error code):

```ts
import { TinyPushError } from "@tinypush/js";

try {
	await tp.inbox.markRead(id);
} catch (e) {
	if (e instanceof TinyPushError && e.status === 404) removeFromUi(id);
}
```

## TypeScript

Types are included: `TinyPush`, `TinyPushConfig`, `InboxItem`, `InboxPage`, `InboxCounts`, `InboxStatus`, `ListOptions`, `ItemUpdate`, `MarkAllAction`, `InboxList`, `InboxListState`, `ConnectionStatus`, `PushState` and `PushMessage`. `InboxItem.payload` is `unknown`, so narrow it to your own payload shape.

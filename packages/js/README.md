# @tinypush/js

Browser client for TinyPush: the notification inbox, live updates and web push. No framework required.

Nothing is preconfigured. You always pass the API URL and a way to get an end-user token.

## Install

```sh
npm install @tinypush/js
```

Or, on a static site:

```html
<script src="https://cdn.jsdelivr.net/npm/@tinypush/js/dist/tinypush.js"></script>
<script>
  const tp = TinyPush.init({ apiUrl: "https://api.example.com", getToken: fetchToken });
</script>
```

## Tokens

End-user tokens are issued with your project API key (`POST /v1/end-user-tokens`), which must stay on your server. Give the client either:

- `token`: a token your page already has, or
- `getToken`: a function that fetches one from your backend. It is called again whenever the API answers 401, so expired tokens renew themselves.

## Usage

```ts
import { createTinyPush } from "@tinypush/js";

const tp = createTinyPush({
	apiUrl: "https://api.example.com",
	getToken: () => fetch("/api/tinypush-token").then((r) => r.text()),
	userId: currentUser.id, // optional: scopes the connection shared between tabs
	serviceWorkerUrl: "/tinypush-sw.js", // optional: needed for web push
});

const { data, nextCursor } = await tp.inbox.list({
	status: "unread",
	limit: 20,
});
await tp.inbox.markRead(data[0].id);
await tp.inbox.markAll("read");

const stop = tp.onNotification((item) => showToast(item));
tp.onCounts(({ unread }) => setBadge(unread));
tp.onStatus((status) => console.log(status)); // connecting | live | reconnecting
```

Live updates use one connection per browser: tabs elect a leader, which shares events with the others. The connection opens with the first `on*` subscriber and closes when the last one unsubscribes.

## Web push

Service workers must be served from your own origin. Add a file such as `/tinypush-sw.js`:

```js
importScripts("https://cdn.jsdelivr.net/npm/@tinypush/js/dist/sw.js");
```

Then, from a click handler:

```ts
const state = await tp.push.state(); // { supported, permission, subscribed } or { supported: false, reason }
await tp.push.enable();
await tp.push.disable();
tp.push.onMessage((msg) => console.log("push while open", msg));
```

Clicking a notification focuses an open tab, or opens `payload.url` when the notification has one.

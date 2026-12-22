# @tinypush/node

**[Documentation](https://tinypush.app/docs/sdk/node)** · [Guide: show notifications in your app](https://tinypush.app/docs/inbox) · [GitHub](https://github.com/tinypushapp/tinypush/tree/main/packages/node)

The server client for [tinypush](https://tinypush.app). It sends notifications and gives your signed-in users an inbox token. It has no dependencies and needs Node.js 20 or later.

> This package uses your API key, so keep it on the server. In the browser, use [`@tinypush/inbox`](https://tinypush.app/docs/sdk/inbox), [`@tinypush/react`](https://tinypush.app/docs/sdk/react) or [`@tinypush/js`](https://tinypush.app/docs/sdk/js).

## Install

```sh
npm install @tinypush/node
```

Create a key in the [dashboard](https://console.tinypush.app) and set it on your server as `TINYPUSH_API_KEY`:

```ts
import { createTinyPush } from "@tinypush/node";

export const tinypush = createTinyPush();
```

You can also pass `createTinyPush({ apiKey, apiUrl, timeoutMs })`. If you host tinypush yourself, set `apiUrl` or `TINYPUSH_API_URL`.

## Send a notification

```ts
await tinypush.send({
	userIds: ["user_123"],
	category: "order",
	payload: {
		title: "Order shipped",
		body: "It arrives on Friday.",
		url: "/orders/42",
	},
});
```

`userIds` are your own ids, up to 1,000 per call. Add `webPush: true` to also reach browsers where your site is closed.

### Safe retries

Pass an `idempotencyKey` when a send might run twice, such as in a webhook or a job:

```ts
await tinypush.send(
	{ userIds: ["user_123"], payload: { title: "Order shipped" } },
	{ idempotencyKey: "order-42-shipped" },
);
```

Your user is notified once, however often it runs. Sends with a key are also retried up to twice after a network or server error. Sends without one are never retried, because the first try may have worked.

## Add the token endpoint

The browser needs a short-lived token for the signed-in user. Return that user's id, or `null` if nobody is signed in, which answers `401`. Use the same id you pass to `send`.

Always take the id from your own session. Never read it from the request body or URL, or anyone could open someone else's inbox.

**Next.js** (`app/api/tinypush-token/route.ts`), with `auth` standing in for your own session check:

```ts
import { auth } from "@/auth";
import { tinypush } from "@/lib/tinypush";

export const POST = tinypush.tokenHandler(async () => (await auth())?.user?.id);
```

**Express**, after your session middleware:

```ts
app.post(
	"/api/tinypush-token",
	tinypush.expressTokenHandler((req) => req.user?.id),
);
```

`tokenHandler` works with any framework that uses web `Request` and `Response`, such as Hono and Remix. Anywhere else, call `createUserToken` yourself:

```ts
const { token, expiresAt } = await tinypush.createUserToken("user_123", {
	expiresIn: 3600,
});
```

Then show the inbox:

```html
<script src="https://cdn.jsdelivr.net/npm/@tinypush/inbox/dist/tinypush-inbox.js"></script>
<tinypush-inbox api-url="https://api.tinypush.app" token-url="/api/tinypush-token"></tinypush-inbox>
```

## Broadcast to everyone online

```ts
await tinypush.broadcast({ payload: { title: "New version available" } });
```

Everyone connected gets a live toast. It isn't stored, so people who are offline miss it.

## Errors

Failed calls throw a `TinyPushError`:

```ts
import { TinyPushError } from "@tinypush/node";

try {
	await tinypush.send({ userIds: [], payload: {} });
} catch (error) {
	if (error instanceof TinyPushError)
		console.log(error.status, error.code, error.issues);
}
```

`code` is the API's error code, such as `validation_error`, `invalid_api_key` or `rate_limited`. If no response arrived, `status` is `0` and `code` is `network_error`.

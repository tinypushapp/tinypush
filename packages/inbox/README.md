# @tinypush/inbox

**[Documentation](https://tinypush.app/docs/sdk/inbox)** · [Guide: show notifications in your app](https://tinypush.app/docs/inbox) · [GitHub](https://github.com/tinypushapp/tinypush/tree/main/packages/inbox)

`<tinypush-inbox>` is a drop-in notification inbox for [tinypush](https://tinypush.app). It is a standard web component, so it works in plain HTML, React, Vue, Svelte or anything else. It is built on [`@tinypush/js`](https://tinypush.app/docs/sdk/js).

You get a bell with an unread badge that opens a panel. The panel has:

- Inbox, Unread and Archived tabs
- live updates
- mark read or unread, archive, mark all as read, and "load more"
- loading, error (with retry) and empty states
- server rendering support: importing it on the server is safe

It renders in a shadow DOM, so your page's styles don't leak in. You theme it with CSS variables.

![The tinypush inbox: a bell with an unread badge, opened to a list of notifications](https://tinypush.app/screenshots/inbox-popover-light.png)

## Any website: two lines of HTML

```html
<script src="https://cdn.jsdelivr.net/npm/@tinypush/inbox/dist/tinypush-inbox.js"></script>

<tinypush-inbox api-url="https://api.tinypush.app" token-url="/api/tinypush-token"></tinypush-inbox>
```

No JavaScript needed. `token-url` is an endpoint on **your** backend that returns an end-user token for the signed-in user (see [End-user tokens](https://tinypush.app/docs/inbox)). It can answer with the token as plain text or pass through the JSON from `POST /v1/end-user-tokens`. The element sends it a `POST` with the user's cookies, and again whenever the token expires.

| Attribute   | Description                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------- |
| `api-url`   | The tinypush API origin.                                                                    |
| `token-url` | Your endpoint that returns a token.                                                         |
| `token`     | A token you already have, instead of `token-url`.                                           |
| `user-id`   | Optional. Keeps tabs' shared connection separate per user if one browser switches accounts. |

This works the same in WordPress, Webflow, Rails or Django templates, or any other HTML page.

### Sharing a client

To also use the JavaScript API (for toasts or web push), create the client yourself and hand it to the element. The script file includes `@tinypush/js` as `window.TinyPush`:

```html
<tinypush-inbox></tinypush-inbox>
<script>
  const tp = TinyPush.init({ apiUrl: "https://api.tinypush.app", getToken: fetchToken });
  document.querySelector("tinypush-inbox").client = tp;
</script>
```

## With a bundler

```sh
npm install @tinypush/inbox @tinypush/js
```

```ts
import { createTinyPush } from "@tinypush/js";
import "@tinypush/inbox"; // registers <tinypush-inbox>

const tp = createTinyPush({ apiUrl: "https://api.tinypush.app", getToken });
document.querySelector("tinypush-inbox")!.client = tp;
```

To register the element under another tag name, call `defineInbox("my-inbox")`.

### React

Use [`<Inbox />` from `@tinypush/react`](https://tinypush.app/docs/sdk/react#prebuilt-inbox): it wires the client in for you, types its props and is safe with server rendering (Next.js, Remix).

To use the element directly instead, set `client` as a property through a ref:

```tsx
import "@tinypush/inbox";

export function NotificationBell() {
	return (
		<tinypush-inbox
			ref={(el) => {
				if (el) el.client = tp;
			}}
		/>
	);
}
```

With TypeScript, declare the element once (for example in `src/tinypush.d.ts`):

```ts
import type { TinyPushInbox } from "@tinypush/inbox";
import type { DetailedHTMLProps, HTMLAttributes } from "react";

declare module "react" {
	namespace JSX {
		interface IntrinsicElements {
			"tinypush-inbox": DetailedHTMLProps<
				HTMLAttributes<TinyPushInbox>,
				TinyPushInbox
			> & {
				mode?: "popover" | "inline";
				category?: string;
				limit?: number | string;
				heading?: string;
				align?: "left" | "right";
			};
		}
	}
}
```

For a fully custom UI, use the hooks in [`@tinypush/react`](https://tinypush.app/docs/sdk/react) instead.

## Attributes

| Attribute  | Values              | Default         |
| ---------- | ------------------- | --------------- |
| `mode`     | `popover`, `inline` | `popover`       |
| `category` | a category name     | all categories  |
| `limit`    | page size           | server default  |
| `heading`  | panel title         | `Notifications` |
| `align`    | `right`, `left`     | `right`         |

`inline` renders the panel without the bell, for a full notifications page.

![The inbox in inline mode, embedded in a page without the bell](https://tinypush.app/screenshots/inbox-inline-light.png)

With nothing to show, each tab has an empty state:

![The inbox's empty state: "No notifications yet."](https://tinypush.app/screenshots/inbox-empty-light.png)

## Reading and opening

The element renders `payload.title`, `payload.body` and `payload.url`. Long titles are cut to two lines and bodies to three. Clicking a notification expands it to its full text and marks it read. If it has a `url` (http or https only), the expanded view has an **Open** button:

![An expanded notification showing its full title and body, with an Open button](https://tinypush.app/screenshots/inbox-expanded-light.png)

Each row also has icon buttons for mark read or unread and archive (restore in the Archived tab). They show on hover and keyboard focus, and always on touch screens.

**Open** follows the `url`. To route it yourself, cancel the `tinypush-select` event:

```js
inbox.addEventListener("tinypush-select", (e) => {
	e.preventDefault();
	router.push(e.detail.item.payload.url);
});
```

## Theming

Set CSS variables on the element:

```css
tinypush-inbox {
	--tp-accent: #7c3aed;
	--tp-radius: 12px;
	--tp-width: 420px;
}
```

| Variable                                                      | Controls             |
| ------------------------------------------------------------- | -------------------- |
| `--tp-font`                                                   | Font family          |
| `--tp-fg`, `--tp-muted`                                       | Text colors          |
| `--tp-bg`, `--tp-border`, `--tp-hover-bg`, `--tp-unread-bg`   | Surfaces             |
| `--tp-accent`                                                 | Links and active tab |
| `--tp-badge-bg`, `--tp-badge-fg`                              | Unread badge         |
| `--tp-radius`, `--tp-width`, `--tp-max-height`, `--tp-shadow` | Panel shape          |

With `--tp-accent: #7c3aed; --tp-unread-bg: #f5f3ff; --tp-badge-bg: #7c3aed; --tp-radius: 16px;`:

![The inbox with a purple accent and rounder corners](https://tinypush.app/screenshots/inbox-popover-brand.png)

For anything else, style these parts: `::part(trigger)`, `::part(badge)`, `::part(panel)`, `::part(header)`, `::part(list)`, `::part(item)`, `::part(empty)` and `::part(error)`.

### Dark mode

The defaults are light. For a dark page, override the colors:

```css
tinypush-inbox {
	--tp-fg: #fafafa;
	--tp-muted: #a1a1aa;
	--tp-bg: #18181b;
	--tp-border: #27272a;
	--tp-hover-bg: #27272a;
	--tp-accent: #60a5fa;
	--tp-unread-bg: rgb(96 165 250 / 0.1);
}
```

![The inbox themed for a dark page](https://tinypush.app/screenshots/inbox-popover-dark.png)

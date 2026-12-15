# @tinypush/inbox

`<tinypush-inbox>` is a drop-in notification inbox for [tinypush](https://tinypush.app). It is a standard web component, so it works in plain HTML, React, Vue, Svelte or anything else. It is built on [`@tinypush/js`](https://tinypush.app/docs/sdk/js).

You get a bell with an unread badge that opens a panel. The panel has:

- Inbox, Unread and Archived tabs
- live updates
- mark read or unread, archive, mark all as read, and "load more"
- loading, error (with retry) and empty states

It renders in a shadow DOM, so your page's styles don't leak in. You theme it with CSS variables.

## Static site

```html
<script src="https://cdn.jsdelivr.net/npm/@tinypush/inbox/dist/tinypush-inbox.js"></script>

<tinypush-inbox></tinypush-inbox>

<script>
  const tp = TinyPush.init({ apiUrl: "https://api.tinypush.app", getToken: fetchToken });
  document.querySelector("tinypush-inbox").client = tp;
</script>
```

This one file includes `@tinypush/js`, so `TinyPush.init` is available without a second script.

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

In React 19, set `client` as a property through a ref:

```tsx
<tinypush-inbox
	ref={(el) => {
		if (el) el.client = tp;
	}}
/>;
```

## Attributes

| Attribute  | Values              | Default         |
| ---------- | ------------------- | --------------- |
| `mode`     | `popover`, `inline` | `popover`       |
| `category` | a category name     | all categories  |
| `limit`    | page size           | server default  |
| `heading`  | panel title         | `Notifications` |
| `align`    | `right`, `left`     | `right`         |

`inline` renders the panel without the bell, for a full notifications page.

## Clicks

The element renders `payload.title`, `payload.body` and `payload.url`. Clicking a notification marks it read and follows `url` (only http and https links). To route the click yourself, cancel the `tinypush-select` event:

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

For anything else, style these parts: `::part(trigger)`, `::part(badge)`, `::part(panel)`, `::part(header)`, `::part(list)`, `::part(item)`, `::part(empty)` and `::part(error)`.

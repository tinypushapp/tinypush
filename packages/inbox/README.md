# @tinypush/inbox

A drop-in notification inbox: `<tinypush-inbox>`. It's a standard web component, so it works in plain HTML, React, Vue, Svelte or anything else. It is built on [`@tinypush/js`](../js).

You get a bell with an unread badge that opens a panel. The panel has Inbox, Unread and Archived tabs, live updates, mark read/unread, archive, mark all as read, and "load more". It handles loading, error (with retry) and empty states.

## Static site

```html
<script src="https://cdn.jsdelivr.net/npm/@tinypush/inbox/dist/tinypush-inbox.js"></script>

<tinypush-inbox></tinypush-inbox>

<script>
  const tp = TinyPush.init({ apiUrl: "https://api.example.com", getToken: fetchToken });
  document.querySelector("tinypush-inbox").client = tp;
</script>
```

This one file includes `@tinypush/js`, so `TinyPush.init` is available without a second script.

## With a bundler

```ts
import { createTinyPush } from "@tinypush/js";
import "@tinypush/inbox"; // registers <tinypush-inbox>

const tp = createTinyPush({ apiUrl: "https://api.example.com", getToken });
document.querySelector("tinypush-inbox")!.client = tp;
```

In React 19, set it as a property: `<tinypush-inbox ref={(el) => { if (el) el.client = tp; }} />`.

## Options

| Attribute  | Values              | Default         |
| ---------- | ------------------- | --------------- |
| `mode`     | `popover`, `inline` | `popover`       |
| `category` | a category name     | all categories  |
| `limit`    | page size           | server default  |
| `heading`  | panel title         | `Notifications` |
| `align`    | `right`, `left`     | `right`         |

Notifications use `payload.title`, `payload.body` and `payload.url`. Clicking one marks it read and follows `url` (http and https only). To handle the click yourself, cancel the `tinypush-select` event:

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

Variables: `--tp-font`, `--tp-fg`, `--tp-muted`, `--tp-bg`, `--tp-border`, `--tp-accent`, `--tp-unread-bg`, `--tp-hover-bg`, `--tp-badge-bg`, `--tp-badge-fg`, `--tp-radius`, `--tp-width`, `--tp-max-height`, `--tp-shadow`.

For anything else, style the parts: `::part(trigger)`, `badge`, `panel`, `header`, `list`, `item`, `empty`, `error`.

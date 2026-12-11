# @tinypush/react

React hooks for the TinyPush inbox, live updates and web push, built on [`@tinypush/js`](../js). No other dependencies.

```sh
npm install @tinypush/react @tinypush/js
```

```tsx
import { createTinyPush } from "@tinypush/js";
import { TinyPushProvider, useInbox, useInboxCounts } from "@tinypush/react";

// Create once, outside render. Nothing is preconfigured.
const tp = createTinyPush({
	apiUrl: import.meta.env.VITE_TINYPUSH_API_URL,
	getToken: () => fetch("/api/tinypush-token").then((r) => r.text()),
});

export function App() {
	return (
		<TinyPushProvider client={tp}>
			<Inbox />
		</TinyPushProvider>
	);
}

function Inbox() {
	const { unread } = useInboxCounts();
	const {
		items,
		isLoading,
		error,
		isEmpty,
		reload,
		hasMore,
		loadMore,
		markRead,
	} = useInbox({ status: "inbox", limit: 20 });

	if (isLoading) return <p>Loading…</p>;
	if (error && items.length === 0)
		return <button onClick={reload}>Retry</button>;
	if (isEmpty) return <p>No notifications</p>;
	// ...
}
```

## Hooks

| Hook                             | Returns                                                                                                                                                                                                                                                     |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useInbox(options)`              | `items`, `isLoading`, `isLoadingMore`, `error`, `isEmpty`, `hasMore`, `reload`, `loadMore`, `update`, `markRead`, `markUnread`, `archive`, `markAllRead`, `markAllSeen`. New notifications are added live. Updates are optimistic and roll back on failure. |
| `useInboxCounts()`               | `unread`, `unseen`, `counts`, `error`. Live.                                                                                                                                                                                                                |
| `useNotificationEvents(handler)` | Calls `handler` for each new notification, e.g. to show a toast.                                                                                                                                                                                            |
| `useConnectionStatus()`          | `"idle" \| "connecting" \| "live" \| "reconnecting"`                                                                                                                                                                                                        |
| `usePush()`                      | `state`, `isSupported`, `isSubscribed`, `isPending`, `error`, `enable`, `disable`. Call `enable` from a click.                                                                                                                                              |
| `useTinyPush()`                  | The client, for anything else.                                                                                                                                                                                                                              |

For a ready-made UI, use [`@tinypush/inbox`](../inbox).

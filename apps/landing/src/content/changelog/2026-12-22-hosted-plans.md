---

title: Hosted plans, broadcasts and a new inbox
date: 2026-12-22
---

- Hosted plans: Hobby (free), Pro and Scale, with checkout, billing history and usage meters in Settings.
- Broadcasts: send a live toast to everyone connected right now with `POST /v1/notifications/broadcast`.
- Redesigned drop-in inbox, `<tinypush-inbox>`, with Inbox, Unread and Archived tabs.
- Web push is now opt-in per notification: pass `webPush: true`.
- Live streams reconnect at staggered times, so a restart doesn't bring every client back at once.
- tinypush is now MIT licensed.

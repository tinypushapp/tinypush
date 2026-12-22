export interface Faq {
	q: string;
	a: string;
}

// Rendered by the FAQ section and as FAQPage structured data on the homepage.
export const FAQS: Faq[] = [
	{
		q: "Is tinypush an open-source alternative to Knock or Novu?",
		a: "For in-app and web push notifications, yes. tinypush stays small on purpose: a notification inbox with live delivery, web push, unread/unseen counts, a drop-in bell and React hooks. There are no workflows, templates, email or SMS.",
	},
	{
		q: "Do my users get notified when the app is closed?",
		a: "Yes, if they allow browser notifications and you send with webPush: true. Every browser they subscribed with then gets a push, even when your app isn't open. Open tabs always get notifications live.",
	},
	{
		q: "What happens if a user's browser tab is offline?",
		a: "Every notification is saved before it's delivered. When the tab reconnects, tinypush replays what it missed (up to the 100 most recent), and anything older is in the inbox.",
	},
	{
		q: "Do I have to build the inbox UI myself?",
		a: "No. <tinypush-inbox> is a ready-made bell and inbox that works on any website and is themed with CSS variables. There are React hooks and a plain JavaScript client if you want your own UI, and you can send any JSON your app needs (up to 16 KB).",
	},
	{
		q: "How much does it cost? Can I self-host?",
		a: "tinypush starts free on the Hobby plan (25,000 notifications/month), with paid plans from $19/month. Self-hosting is free too: the source is on GitHub at github.com/tinypushapp/tinypush.",
	},
];

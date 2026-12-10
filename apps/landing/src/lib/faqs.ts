export interface Faq {
	q: string;
	a: string;
}

// Rendered by the FAQ section and as FAQPage structured data on the homepage.
export const FAQS: Faq[] = [
	{
		q: "Is tinypush an open-source alternative to Knock or Novu?",
		a: "For in-app notifications, yes. tinypush does one thing: a self-hosted notification inbox, with one service and Postgres. You get Postgres persistence, SSE live delivery, unread/unseen counts, and an OpenAPI-generated SDK. There are no workflows, templates, email or SMS, and it is still an early preview.",
	},
	{
		q: "Why only Postgres? When would I need Redis?",
		a: "Postgres stores the notification rows, runs graphile-worker jobs, and fans out live events via LISTEN/NOTIFY. A single API + worker pair needs no extra dependencies. Redis fan-out for larger multi-server deployments is planned but not built yet, and SSE has not been load-tested at scale.",
	},
	{
		q: "What happens if a user's browser tab is offline?",
		a: "Every notification is saved to Postgres first. When the tab reconnects, EventSource automatically sends Last-Event-ID (or ?since=) and tinypush replays the missed notifications (up to the 100 most recent). Clients dedupe by id, and can refetch the inbox for anything older.",
	},
	{
		q: "Does tinypush force UI components or payload templates?",
		a: "No. Payloads are completely opaque JSON—send whatever structure your app needs and render it with your own components. Payloads are capped at 16 KB.",
	},
	{
		q: "Is there pricing or a hosted version?",
		a: "tinypush will be free to self-host, and the repository goes public soon. There is no hosted version yet.",
	},
];

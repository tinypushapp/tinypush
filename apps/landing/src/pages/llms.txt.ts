import type { APIRoute } from "astro";
import { FAQS } from "../lib/faqs";
import { CONTACT_EMAIL } from "../lib/site";

// Follows the llms.txt proposal (https://llmstxt.org): a concise, markdown
// summary of the site for language models and AI search tools.
export const GET: APIRoute = ({ site }) => {
	const url = (path: string) => (site ? new URL(path, site).href : path);

	const body = `# tinypush

> tinypush is a lightweight API for sending real-time in-app and web push notifications to your users. Your backend sends notifications over a REST API; tinypush stores them and delivers them live to every open browser tab over Server-Sent Events (SSE), sends a web push to subscribed browsers, and replays anything missed after a reconnect.

Status: early preview. The hosted service is live and free during the preview (sign up at the console). Self-hosting is free; the source is at https://github.com/tinypushapp/tinypush. APIs may still change.

Key facts:
- Send: \`POST /v1/notifications\` with an API key from your backend. Idempotency keys and cursor pagination are supported.
- Receive: the browser opens an \`EventSource\` to \`/v1/inbox/stream\` and gets \`notification\` and \`counts\` (unread/unseen) events.
- Durability: every notification is written to Postgres before it is pushed. On reconnect, the stream replays missed notifications using \`Last-Event-ID\`.
- Web push: browsers that subscribe get a push notification even when the app is closed.
- Multi-tab: read state and unread badges stay in sync across every open tab.
- Headless: payloads are opaque JSON (up to 16 KB), rendered with your own UI components.
- Stack: Node.js and TypeScript API, a background worker, Postgres (LISTEN/NOTIFY for fan-out). No Redis required.
- Scope: in-app and web push notifications only. No email, SMS, workflows or templates, unlike Knock or Novu.

## Pages

- [Agent Skill (SKILL.md)](${url("/SKILL.md")}): complete copy-paste integration skill for Cursor, Claude Code, Codex, and Windsurf
- [Home](${url("/")}): what tinypush does, integration examples, architecture and FAQ
- [Docs](${url("/docs/")}): introduction and overview
- [Quickstart](${url("/docs/quickstart/")}): API key, first notification, personal inbox
- [AI coding agents](${url("/docs/ai-agents/")}): using SKILL.md and prompts with Cursor, Claude Code, and other AI tools
- [Send notifications](${url("/docs/sending/")}): request fields, idempotency, batching
- [Show notifications in your app](${url("/docs/inbox/")}): end-user tokens, inbox, live stream
- [Web push](${url("/docs/web-push/")}): service worker and subscriptions
- [Alerts from scripts and servers](${url("/docs/alerts/")}): cron, uptime, job and error alerts
- [API reference](${url("/docs/api-reference/")}): every integration endpoint
- [Use cases](${url("/use-cases/")}): what you can build, with implementation strategies
- [Pricing](${url("/pricing/")}): free during early preview
- [Changelog](${url("/changelog/")}): release notes
- [About](${url("/about/")}): the team and why tinypush exists

## FAQ

${FAQS.map((faq) => `- **${faq.q}** ${faq.a}`).join("\n")}

## Optional

- [Privacy Policy](${url("/privacy/")})
- [Terms of Service](${url("/terms/")})
- Contact: ${CONTACT_EMAIL}
`;

	return new Response(body, {
		headers: { "Content-Type": "text/plain; charset=utf-8" },
	});
};

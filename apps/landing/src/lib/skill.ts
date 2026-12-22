import { type Endpoint, getEndpoints } from "./openapi";
import {
	API_DOCS_URL,
	DASHBOARD_URL,
	EXAMPLE_API_URL,
	GITHUB_URL,
} from "./site";

function formatEndpoint(e: Endpoint): string {
	const header = `### \`${e.method} ${e.path}\` (${e.auth === "apiKey" ? "X-API-Key" : "End-user Bearer"})`;
	const lines = [header, "", e.summary];
	if (e.fields.length > 0) {
		lines.push("", "| Field | In | Type | Required | Description |");
		lines.push("| --- | --- | --- | --- | --- |");
		for (const f of e.fields) {
			const desc = f.description.replace(/\|/g, "\\|").replace(/\n+/g, " ");
			lines.push(
				`| \`${f.name}\` | ${f.in} | \`${f.type.replace(/\|/g, "\\|")}\` | ${f.required ? "yes" : "no"} | ${desc} |`,
			);
		}
	}
	lines.push("", `Success status: \`${e.success}\``);
	return lines.join("\n");
}

/**
 * Generates the canonical SKILL.md for AI coding assistants (Cursor, Claude Code,
 * Codex, Windsurf, etc.). Pulls base URLs from `site.ts` and endpoints directly
 * from `packages/sdk/openapi.json` so it stays in sync with the API contract.
 */
export function buildSkillMarkdown(site?: URL): string {
	const api = EXAMPLE_API_URL;
	const siteOrigin = site ? site.origin : "https://tinypush.app";
	const endpoints = getEndpoints();
	const serverEndpoints = endpoints.filter((e) => e.auth === "apiKey");
	const browserEndpoints = endpoints.filter((e) => e.auth === "endUser");

	return `---
name: tinypush
description: Integrate TinyPush real-time in-app notifications, live SSE inbox, and Web Push into any backend, frontend, or script. Use when adding a notification bell, unread counts, live alerts, or push notifications with TinyPush.
---

# TinyPush Integration Skill

TinyPush is a lightweight REST + Server-Sent Events (SSE) + Web Push notification API.
- **API Base URL:** \`${api}\` (or your self-hosted TinyPush URL)
- **Dashboard (API keys):** ${DASHBOARD_URL}
- **Docs:** ${siteOrigin}/docs
- **Interactive OpenAPI Docs:** ${API_DOCS_URL}
- **Source:** ${GITHUB_URL}

---

## 1. Architecture & Golden Rules

1. **Two strictly separated credentials:**
   - \`TINYPUSH_API_KEY\` (\`X-API-Key: tp_...\`) — **Server, scripts, and CI only.** Never expose this in browser code, \`NEXT_PUBLIC_*\`, or \`VITE_*\` env vars.
   - **End-user token** — Short-lived JWT (60s–86400s, default 3600s) minted by your backend via \`POST /v1/end-user-tokens\`. The browser sends it as \`Authorization: Bearer <token>\` (or \`?token=<token>\` for \`EventSource\`).
2. **No user sync required:** \`userId\` is any string you choose (1–255 chars), typically your own authenticated user ID. Make sure the \`userId\` passed to \`POST /v1/notifications\` (\`userIds\`) matches the \`userId\` passed to \`POST /v1/end-user-tokens\`.
3. **Opaque JSON payloads:** \`payload\` and \`metadata\` are stored as-is (max 16 KB each). Web push reads \`payload.title\`, \`payload.body\`, and \`payload.url\`.
4. **Browser SDK \`getToken\` contract:** \`@tinypush/js\` expects \`getToken()\` to resolve to the **raw token string** (\`Promise<string>\`), whereas \`POST /v1/end-user-tokens\` returns JSON \`{ token, expiresAt }\`. Always extract \`.token\` if your backend returns that JSON object.

---

## 2. Backend: Send Notifications

### Node.js / TypeScript with \`@tinypush/node\` (recommended, Node 20+)

\`\`\`ts
// npm install @tinypush/node
import { createTinyPush } from "@tinypush/node";

export const tinypush = createTinyPush(); // reads TINYPUSH_API_KEY and TINYPUSH_API_URL

await tinypush.send(
  { userIds: ["user_123"], payload: { title: "Order shipped", url: "/orders/42" } },
  { idempotencyKey: "order-42-shipped" }, // optional: makes retries safe
);

// Token endpoint. Return the signed-in user's id from the session, never from the request.
// Next.js route handler:
export const POST = tinypush.tokenHandler(async () => (await getCurrentUser())?.id);
// Express:
app.post("/api/tinypush-token", tinypush.expressTokenHandler((req) => req.user?.id));
\`\`\`

Sections below show the same calls without the package.

### Node.js / TypeScript (no dependencies)

\`\`\`ts
const TINYPUSH_API_URL = process.env.TINYPUSH_API_URL ?? "${api}";

export async function sendNotification(input: {
  userIds: string[];
  payload: { title: string; body?: string; url?: string; [key: string]: unknown };
  category?: string;
  metadata?: Record<string, unknown>;
  idempotencyKey?: string;
}) {
  const res = await fetch(\`\${TINYPUSH_API_URL}/v1/notifications\`, {
    method: "POST",
    headers: {
      "X-API-Key": process.env.TINYPUSH_API_KEY!,
      "Content-Type": "application/json",
      ...(input.idempotencyKey ? { "Idempotency-Key": input.idempotencyKey } : {}),
    },
    body: JSON.stringify({
      userIds: input.userIds, // 1 to 1,000 IDs per request
      payload: input.payload,
      category: input.category,
      metadata: input.metadata,
    }),
  });
  if (!res.ok) {
    throw new Error(\`tinypush \${res.status}: \${await res.text()}\`);
  }
  return res.json() as Promise<{ data: Array<{ id: string; userId: string }> }>;
}
\`\`\`

### Python (\`requests\`)

\`\`\`python
import os
import requests

def send_notification(user_ids, payload, category=None, metadata=None, idempotency_key=None):
    headers = {"X-API-Key": os.environ["TINYPUSH_API_KEY"]}
    if idempotency_key:
        headers["Idempotency-Key"] = idempotency_key
    r = requests.post(
        f"{os.environ.get('TINYPUSH_API_URL', '${api}')}/v1/notifications",
        headers=headers,
        timeout=10,
        json={
            "userIds": user_ids,
            "payload": payload,
            **({"category": category} if category else {}),
            **({"metadata": metadata} if metadata else {}),
        },
    )
    r.raise_for_status()
    return r.json()
\`\`\`

### cURL / Bash

\`\`\`bash
curl -fsS -X POST "${api}/v1/notifications" \\
  -H "X-API-Key: $TINYPUSH_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"userIds":["user_123"],"category":"order","payload":{"title":"Order shipped","body":"Package #42 is on the way","url":"/orders/42"}}'
\`\`\`

---

## 3. Backend: Issue End-User Tokens

Add an authenticated endpoint on your server so the browser can request a token for the currently signed-in user.

### Express / Node example

\`\`\`ts
app.post("/api/tinypush-token", requireAuth, async (req, res) => {
  const r = await fetch(\`\${process.env.TINYPUSH_API_URL ?? "${api}"}/v1/end-user-tokens\`, {
    method: "POST",
    headers: {
      "X-API-Key": process.env.TINYPUSH_API_KEY!,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      userId: String(req.user.id),
      expiresIn: 3600, // 60 to 86400 seconds
    }),
  });
  res.status(r.status).json(await r.json()); // { token, expiresAt }
});
\`\`\`

### Next.js App Router (\`app/api/tinypush-token/route.ts\`)

\`\`\`ts
import { NextResponse } from "next/server";

export async function POST() {
  const user = await getCurrentUser(); // replace with your auth check
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const r = await fetch(\`\${process.env.TINYPUSH_API_URL ?? "${api}"}/v1/end-user-tokens\`, {
    method: "POST",
    headers: {
      "X-API-Key": process.env.TINYPUSH_API_KEY!,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ userId: String(user.id), expiresIn: 3600 }),
  });

  const body = await r.json();
  return NextResponse.json(body, { status: r.status });
}
\`\`\`

---

## 4. Browser: Inbox, Live SSE & Multi-Tab Sync (\`@tinypush/js\`)

Install the lightweight zero-dependency browser SDK:

\`\`\`bash
npm install @tinypush/js
\`\`\`

Initialize once per signed-in session. \`@tinypush/js\` automatically:
- Renews expired tokens on \`401\` via \`getToken\`
- Opens a single shared SSE connection per browser across all open tabs (Web Locks + BroadcastChannel)
- Deduplicates notifications replayed during \`Last-Event-ID\` / \`?since=\` catch-up

\`\`\`ts
import { createTinyPush } from "@tinypush/js";

export const tp = createTinyPush({
  apiUrl: "${api}",
  userId: currentUser.id, // scopes cross-tab lock when users can switch accounts
  serviceWorkerUrl: "/tinypush-sw.js", // required only if enabling web push
  getToken: async () => {
    const res = await fetch("/api/tinypush-token", { method: "POST" });
    if (!res.ok) throw new Error("Failed to fetch TinyPush token");
    const { token } = (await res.json()) as { token: string };
    return token; // MUST return the raw JWT string
  },
});

// 1. Live notifications & unread/unseen badge counts
const stopNotifs = tp.onNotification((item) => {
  console.log("New notification:", item.payload);
});
const stopCounts = tp.onCounts(({ unread, unseen }) => {
  console.log({ unread, unseen });
});

// 2. Paginated, optimistic live inbox list
const list = tp.inbox.createList({ status: "inbox", limit: 20 });
const stopList = list.subscribe(() => {
  const { items, nextCursor, isLoading } = list.getState();
  renderInbox(items, { nextCursor, isLoading });
});

// 3. Mark states (markRead also marks seen)
await tp.inbox.markRead(id);
await tp.inbox.update(id, { seen: true });
await tp.inbox.archive(id);
await tp.inbox.markAll("read"); // or ("seen", "category")
\`\`\`

### Raw Browser JS (without \`@tinypush/js\`)

\`\`\`ts
const { token } = await (await fetch("/api/tinypush-token", { method: "POST" })).json();
const auth = { Authorization: \`Bearer \${token}\` };

const { data } = await (await fetch("${api}/v1/inbox/notifications", { headers: auth })).json();

const stream = new EventSource(\`${api}/v1/inbox/stream?token=\${encodeURIComponent(token)}\`);
stream.addEventListener("notification", (e) => console.log(JSON.parse(e.data)));
stream.addEventListener("counts", (e) => console.log(JSON.parse(e.data)));
\`\`\`

---

## 5. Browser: Web Push Setup

1. Serve a service worker from your **own origin** at \`/public/tinypush-sw.js\`:

\`\`\`js
importScripts("https://cdn.jsdelivr.net/npm/@tinypush/js/dist/sw.js");
\`\`\`

2. Trigger permission and subscription inside a **user gesture** (click handler):

\`\`\`ts
const state = await tp.push.state();
// -> { supported: true, permission: "default" | "granted" | "denied", subscribed: boolean }
// or { supported: false, reason: string }

button.addEventListener("click", async () => {
  const enabled = await tp.push.enable();
  console.log("Push enabled:", enabled);
});
\`\`\`

Notes:
- Requires **HTTPS** (or \`http://localhost\`).
- On iOS/iPadOS 16.4+, users must add the site to their Home Screen (with a Web App Manifest) and open it from there.
- Clicking a push notification focuses an existing tab or opens \`payload.url\`.

---

## 6. Complete Endpoint Reference

### Server Endpoints (\`X-API-Key: tp_...\`)

${serverEndpoints.map(formatEndpoint).join("\n\n")}

### Browser Endpoints (\`Authorization: Bearer <endUserToken>\`)

${browserEndpoints.map(formatEndpoint).join("\n\n")}

---

## 7. Verification Checklist for AI Agents

- [ ] \`TINYPUSH_API_KEY\` is only referenced in server-side code / scripts / CI.
- [ ] Backend has an authenticated token endpoint calling \`POST /v1/end-user-tokens\`.
- [ ] Frontend \`getToken()\` returns the \`token\` **string** (not a JSON object or \`{ token }\` wrapper).
- [ ] \`userIds\` in \`POST /v1/notifications\` matches \`userId\` in \`POST /v1/end-user-tokens\`.
- [ ] \`Idempotency-Key\` header is set on webhook/retryable sends.
- [ ] \`tp.push.enable()\` is only called from a user click handler, and \`/tinypush-sw.js\` is served at the app's own origin.
- [ ] Every \`onNotification\` / \`onCounts\` / \`list.subscribe\` listener is unsubscribed on component unmount.
`;
}

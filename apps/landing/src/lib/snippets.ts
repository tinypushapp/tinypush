/**
 * Canonical integration snippets. Docs pages, use-case pages and the landing
 * page import these, so a change to the API contract is made here once.
 * Keep them minimal, complete and runnable as-is.
 */
import { EXAMPLE_API_URL as API, DASHBOARD_URL } from "./site";

export interface Snippet {
	label: string;
	code: string;
}

export const API_KEY_HELP = {
	url: `${DASHBOARD_URL}/projects`,
	text: "Create a project and an API key in the tinypush dashboard, then export it as TINYPUSH_API_KEY.",
};

export const ENV: Snippet = {
	label: "shell",
	code: `# From ${DASHBOARD_URL} → your project → API keys
export TINYPUSH_API_KEY="tp_..."`,
};

// Sending (server side, API key)

export const SEND_CURL: Snippet = {
	label: "curl",
	code: `curl -X POST ${API}/v1/notifications \\
  -H "X-API-Key: $TINYPUSH_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"userIds":["ops"],"payload":{"title":"Hello from tinypush"}}'`,
};

export const SEND_NODE: Snippet = {
	label: "Node.js 18+ · tinypush.js",
	code: `// One helper for every send. Pass an idempotency key when a send may be retried.
export function notify(body, idempotencyKey) {
  return fetch("https://api.tinypush.app/v1/notifications", {
    method: "POST",
    headers: {
      "X-API-Key": process.env.TINYPUSH_API_KEY,
      "Content-Type": "application/json",
      ...(idempotencyKey && { "Idempotency-Key": idempotencyKey }),
    },
    body: JSON.stringify(body),
  });
}`,
};

export const SEND_PYTHON: Snippet = {
	label: "Python · tinypush.py",
	code: `import os, requests

def notify(user_ids, title, body="", category="alert", url=None, key=None):
    """Sends one notification, also as web push. Pass key when a send may repeat."""
    payload = {"title": title, "body": body, **({"url": url} if url else {})}
    headers = {"X-API-Key": os.environ["TINYPUSH_API_KEY"]}
    if key:
        headers["Idempotency-Key"] = key
    requests.post(
        "https://api.tinypush.app/v1/notifications",
        headers=headers,
        json={"userIds": list(user_ids), "webPush": True,
              "category": category, "payload": payload},
        timeout=10,
    ).raise_for_status()`,
};

export const SEND_BASH: Snippet = {
	label: "bash · save as /usr/local/bin/tinypush",
	code: `#!/usr/bin/env bash
# Usage: tinypush "<title>" ["<body>"] [category] [idempotency-key]
# Sends to user "ops", also as web push. jq keeps quotes and newlines valid JSON.
jq -n --arg t "$1" --arg b "\${2:-}" --arg c "\${3:-alert}" \\
  '{userIds: ["ops"], webPush: true, category: $c, payload: {title: $t, body: $b}}' |
curl -fsS -X POST https://api.tinypush.app/v1/notifications \\
  -H "X-API-Key: $TINYPUSH_API_KEY" \\
  -H "Content-Type: application/json" \\
  \${4:+-H "Idempotency-Key: $4"} \\
  --data-binary @- > /dev/null`,
};

// Receiving (browser, end-user token)

export const TOKEN_NODE: Snippet = {
	label: "Your backend · Express",
	code: `// The browser never sees your API key. It asks your backend for a
// short-lived token for the signed-in user.
app.post("/api/tinypush-token", requireLogin, async (req, res) => {
  const r = await fetch("https://api.tinypush.app/v1/end-user-tokens", {
    method: "POST",
    headers: { "X-API-Key": process.env.TINYPUSH_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ userId: req.user.id }),
  });
  res.send((await r.json()).token);
});`,
};

export const BROWSER_INBOX: Snippet = {
	label: "Browser · @tinypush/js + @tinypush/inbox",
	code: `import { createTinyPush } from "@tinypush/js";
import "@tinypush/inbox"; // registers <tinypush-inbox>

const tp = createTinyPush({
  apiUrl: "https://api.tinypush.app",
  getToken: () => fetch("/api/tinypush-token", { method: "POST" }).then((r) => r.text()),
});

// Put <tinypush-inbox></tinypush-inbox> in your header, then connect it:
document.querySelector("tinypush-inbox").client = tp;`,
};

export const BROWSER_PUSH: Snippet = {
	label: "Browser · enable web push (call from a click)",
	code: `async function enablePush(token) {
  const auth = { Authorization: \`Bearer \${token}\` };
  if ((await Notification.requestPermission()) !== "granted") return;
  const { publicKey } = await (await fetch("${API}/v1/inbox/push/config", { headers: auth })).json();
  await navigator.serviceWorker.register("/sw.js");
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey }));
  await fetch("${API}/v1/inbox/push/subscriptions", {
    method: "POST",
    headers: { ...auth, "Content-Type": "application/json" },
    body: JSON.stringify(sub),
  });
}`,
};

export const SERVICE_WORKER: Snippet = {
	label: "sw.js · serve from your site root",
	code: `// tinypush sends { title, body, data: { notificationId, category, url } }
self.addEventListener("push", (e) => {
  const msg = e.data?.json() ?? { title: "New notification" };
  e.waitUntil(self.registration.showNotification(msg.title, { body: msg.body, data: msg.data }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow(e.notification.data?.url ?? "/"));
});`,
};

/**
 * A personal alert inbox in one file: for the monitoring use cases, where the
 * recipient is you. Localhost counts as a secure origin, so web push works.
 */
export const PERSONAL_INBOX: Snippet = {
	label: "inbox.mjs · run with: node inbox.mjs",
	code: `// Personal alert inbox: http://localhost:8080 (Node 18+, no dependencies).
// Send alerts to userIds: ["ops"] and they appear here and as desktop push.
import { createServer } from "node:http";

const API = "${API}";
const KEY = process.env.TINYPUSH_API_KEY;

const sw = \`self.addEventListener("push", (e) => {
  const m = e.data?.json() ?? { title: "Alert" };
  e.waitUntil(self.registration.showNotification(m.title, { body: m.body, data: m.data }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow(e.notification.data?.url ?? "/"));
});\`;

const page = \`<!doctype html><meta charset="utf-8"><title>Alerts</title>
<body style="font:15px system-ui;max-width:640px;margin:40px auto">
<h1>Alerts <small id="n"></small></h1>
<button id="push">Enable desktop notifications</button><ul id="list"></ul>
<script type="module">
const API = "\${API}";
const { token } = await (await fetch("/token", { method: "POST" })).json();
const auth = { Authorization: "Bearer " + token };
const add = (x, top) => {
  const li = document.createElement("li");
  li.textContent = new Date(x.createdAt).toLocaleString() + " · " +
    x.payload.title + (x.payload.body ? " — " + x.payload.body : "");
  top ? list.prepend(li) : list.append(li);
};
const { data } = await (await fetch(API + "/v1/inbox/notifications", { headers: auth })).json();
data.forEach((x) => add(x));
const es = new EventSource(API + "/v1/inbox/stream?token=" + encodeURIComponent(token));
es.addEventListener("notification", (e) => add(JSON.parse(e.data), true));
es.addEventListener("counts", (e) => (n.textContent = JSON.parse(e.data).unread + " unread"));
push.onclick = async () => {
  if ((await Notification.requestPermission()) !== "granted") return;
  const { publicKey } = await (await fetch(API + "/v1/inbox/push/config", { headers: auth })).json();
  await navigator.serviceWorker.register("/sw.js");
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
  await fetch(API + "/v1/inbox/push/subscriptions", {
    method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify(sub),
  });
  push.textContent = "Desktop notifications on";
};
</script>\`;

createServer(async (req, res) => {
  if (req.url === "/token" && req.method === "POST") {
    const r = await fetch(API + "/v1/end-user-tokens", {
      method: "POST",
      headers: { "X-API-Key": KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ userId: "ops", expiresIn: 86400 }),
    });
    res.writeHead(r.status, { "Content-Type": "application/json" });
    return res.end(await r.text());
  }
  if (req.url === "/sw.js") {
    res.writeHead(200, { "Content-Type": "text/javascript" });
    return res.end(sw);
  }
  res.writeHead(200, { "Content-Type": "text/html" });
  res.end(page);
}).listen(8080, "127.0.0.1", () => console.log("Alerts inbox on http://localhost:8080"));`,
};

// Reading the stream outside a browser (CLI, server, desktop, mobile)

/** Mint a token and open the SSE stream: the raw protocol, readable anywhere. */
export const STREAM_CURL: Snippet = {
	label: "curl · watch the raw stream",
	code: `# 1. Trade your API key for a token for user "ops"
TOKEN=$(curl -fsS -X POST https://api.tinypush.app/v1/end-user-tokens \\
  -H "X-API-Key: $TINYPUSH_API_KEY" -H "Content-Type: application/json" \\
  -d '{"userId": "ops"}' | jq -r .token)

# 2. Watch the stream: "counts" and "notification" events, live
curl -N https://api.tinypush.app/v1/inbox/stream -H "Authorization: Bearer $TOKEN"`,
};

export const STREAM_NODE: Snippet = {
	label: "Node.js 18+ · no dependencies, reconnects",
	code: `// Reads the SSE stream with fetch, so it works in Node, Bun, Deno,
// Electron and React Native, where there's no EventSource.
const API = "${API}";

async function getToken(userId) {
  const r = await fetch(\`\${API}/v1/end-user-tokens\`, {
    method: "POST",
    headers: { "X-API-Key": process.env.TINYPUSH_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ userId }),
  });
  return (await r.json()).token;
}

export async function listen(userId, onEvent) {
  let lastId;
  for (;;) {
    try {
      const res = await fetch(\`\${API}/v1/inbox/stream\`, {
        headers: {
          Authorization: \`Bearer \${await getToken(userId)}\`,
          ...(lastId && { "Last-Event-ID": lastId }), // replay what we missed
        },
      });
      if (!res.ok) throw new Error(\`stream \${res.status}\`);
      const decoder = new TextDecoder();
      let buf = "";
      for await (const chunk of res.body) {
        buf += decoder.decode(chunk, { stream: true });
        let end;
        while ((end = buf.indexOf("\\n\\n")) !== -1) {
          const msg = { event: "message", data: "" };
          for (const line of buf.slice(0, end).split("\\n")) {
            const [field, ...rest] = line.split(":");
            const value = rest.join(":").trimStart();
            if (field === "event") msg.event = value;
            else if (field === "data") msg.data += value;
            else if (field === "id") lastId = value;
          }
          buf = buf.slice(end + 2);
          if (msg.data) onEvent(msg.event, JSON.parse(msg.data));
        }
      }
    } catch (err) {
      console.error("tinypush stream:", err.message);
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
}

listen("ops", (event, data) => {
  if (event === "notification") console.log("🔔", data.payload.title);
  if (event === "counts") console.log("unread:", data.unread);
});`,
};

export const STREAM_PYTHON: Snippet = {
	label: "Python · requests, reconnects",
	code: `import json, os, time, requests

API = "${API}"

def token(user_id):
    r = requests.post(f"{API}/v1/end-user-tokens", timeout=10,
        headers={"X-API-Key": os.environ["TINYPUSH_API_KEY"]}, json={"userId": user_id})
    r.raise_for_status()
    return r.json()["token"]

def listen(user_id):
    last_id = None
    while True:
        try:
            headers = {"Authorization": f"Bearer {token(user_id)}"}
            if last_id:
                headers["Last-Event-ID"] = last_id  # replay what we missed
            with requests.get(f"{API}/v1/inbox/stream", headers=headers,
                              stream=True, timeout=(10, 60)) as r:
                r.raise_for_status()
                event, data = "message", ""
                for line in r.iter_lines(decode_unicode=True):
                    if line == "":  # blank line ends an event
                        if data:
                            yield event, json.loads(data)
                        event, data = "message", ""
                    elif line.startswith("event:"):
                        event = line[6:].strip()
                    elif line.startswith("data:"):
                        data += line[5:].strip()
                    elif line.startswith("id:"):
                        last_id = line[3:].strip()
        except requests.RequestException as e:
            print("tinypush stream:", e)
        time.sleep(3)

for event, data in listen("ops"):
    if event == "notification":
        print("🔔", data["payload"]["title"])`,
};

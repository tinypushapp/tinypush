# tinypush

A notification inbox for your app: in-app notifications, live in every open tab, plus web push. **One service and Postgres.**

Your backend sends with one API call. tinypush stores the notification, pushes it live to the browser and replays anything missed. It is a lighter, open-source alternative to Knock and Novu. Use the [hosted service](https://tinypush.app/pricing), which has a free plan, or run it yourself.

**Links:** [Docs](https://tinypush.app/docs) · [Quickstart](https://tinypush.app/docs/quickstart) · [API reference](https://api.tinypush.app/docs) · [Changelog](https://tinypush.app/changelog) · [Design write-up](https://www.atulpatare.in/blog/in-app-notification-service)

## Add it to your app

1. **Send** from your backend with `POST /v1/notifications` and your API key.
2. **Add a token endpoint** that swaps your API key for a short-lived token for the signed-in user (`POST /v1/end-user-tokens`).
3. **Show the inbox.** This gives you a bell, an unread badge and a live list:

   ```html
   <script src="https://cdn.jsdelivr.net/npm/@tinypush/inbox/dist/tinypush-inbox.js"></script>
   <tinypush-inbox api-url="https://api.tinypush.app" token-url="/api/tinypush-token"></tinypush-inbox>
   ```

The [inbox guide](https://tinypush.app/docs/inbox) has the full steps. The client packages are on npm:

| Package                             | What it is                                                         |
| ----------------------------------- | ------------------------------------------------------------------ |
| [`@tinypush/inbox`](packages/inbox) | `<tinypush-inbox>`, a drop-in bell and inbox for any website       |
| [`@tinypush/react`](packages/react) | React hooks and an `<Inbox />` component                           |
| [`@tinypush/js`](packages/js)       | Browser client with no dependencies: inbox, live updates, web push |
| [`@tinypush/node`](packages/node)   | Server client: send notifications and add the token endpoint       |

## Principles

- **Store first, push second.** The database row is the notification. A live push is only a hint, and a client that misses one catches up from the database. Broadcasts are the exception: they are live toasts and are never stored.
- **The payload is yours.** Send any JSON, and it is stored as-is. Only web push and the drop-in inbox read `title`, `body` and `url` from it.
- **Our UI or yours.** Use the drop-in inbox, or build your own on the hooks, the client or the API.
- **Few moving parts.** Node and Postgres. There is no Redis.

**Non-goals for now:** workflows, templates, email and SMS, and native mobile push.

## Architecture

```
your backend ──POST /v1/notifications──▶ API ──(row + job, one tx)──▶ Postgres
                                                                         │
                                                                 graphile-worker
                                                        ┌────────────────┴───────────┐
                                                        ▼                            ▼
                                               Postgres LISTEN/NOTIFY        web push (VAPID)
                                                        ▼
                                                SSE gateway ──▶ open tabs
```

**Stack:** Node, Express 5, TypeScript, Postgres 18 (Drizzle and postgres.js), graphile-worker, Server-Sent Events, `web-push`, Vitest and Biome.

The schema is defined in `apps/api/src/core/db/schema.ts`.

## API

The full spec is served at `/openapi.json`, with interactive docs at `/docs`.

| Area            | Endpoints                                                                                                                                                                    | Auth                                 | Status |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ------ |
| Account         | `POST /v1/auth/signup/start`, `/v1/auth/signup/complete`, `POST /v1/auth/login`, `GET /v1/me`, `POST /v1/me/password`, `/v1/auth/forgot-password`, `/v1/auth/reset-password` | none / dashboard JWT                 | ✓      |
| Google, GitHub  | `GET /v1/auth/oauth/:provider`, `GET /v1/auth/oauth/:provider/callback`                                                                                                      | none                                 | ✓      |
| Organization    | `GET`, `PATCH /v1/organization`                                                                                                                                              | dashboard JWT                        | ✓      |
| Billing         | `POST /v1/billing/checkout`, `/portal`, `/change-plan`, `GET /v1/billing/history` (hosted edition, Dodo Payments)                                                            | dashboard JWT                        | ✓      |
| Projects        | `/v1/projects[/:projectId]` (CRUD)                                                                                                                                           | dashboard JWT                        | ✓      |
| API keys        | `/v1/projects/:projectId/api-keys[/:keyId]`                                                                                                                                  | dashboard JWT                        | ✓      |
| Presence        | `GET /v1/projects/:projectId/presence` (who is connected to the live stream right now)                                                                                       | dashboard JWT                        | ✓      |
| Dashboard reads | `GET /v1/projects/:projectId/notifications[/:id]`, `/stats`, `/users`                                                                                                        | dashboard JWT                        | ✓      |
| Send and manage | `POST`, `GET /v1/notifications`, `GET`, `DELETE /v1/notifications/:id`                                                                                                       | project API key                      | ✓      |
| Broadcast       | `POST /v1/notifications/broadcast` (live toast to every connected user; SSE only, not stored)                                                                                | project API key                      | ✓      |
| End-user tokens | `POST /v1/end-user-tokens` (your backend issues a short-lived token for one user)                                                                                            | project API key                      | ✓      |
| End-user inbox  | `GET /v1/inbox/notifications`, `GET /v1/inbox/count`, `PATCH /v1/inbox/notifications/:id`, `POST /v1/inbox/mark-all`                                                         | end-user token                       | ✓      |
| Live stream     | `GET /v1/inbox/stream` (Server-Sent Events: `notification`, `toast` and `counts` events, Last-Event-ID catch-up)                                                             | end-user token (header or `?token=`) | ✓      |
| System health   | `GET /v1/system/health` (API, database, worker heartbeat and job queue; shared by every organization)                                                                        | dashboard JWT                        | ✓      |
| Web push        | `GET /v1/inbox/push/config`, `POST /v1/inbox/push/subscriptions`, `POST /v1/inbox/push/unsubscribe`                                                                          | end-user token                       | ✓      |
| Admin           | `/v1/admin/*` (organizations, projects, users, logs, suspension)                                                                                                             | dashboard JWT, admin role            | ✓      |

End-user tokens use a separate JWT audience, so the API rejects them on dashboard routes and rejects dashboard tokens on inbox routes.

## Roadmap

### Phase 0: Foundations ✓

Postgres with Drizzle migrations, organizations, projects and per-project API keys, sending with batches and idempotency keys, OpenAPI with a generated SDK, and parallel transactional tests. The repo is a monorepo with a dashboard scaffold and a landing page.

### Phase 1: Inbox ✓

- [x] End-user tokens: your backend exchanges its API key for a short-lived JWT, and every inbox query is scoped to `(project, user)`
- [x] `POST /v1/notifications` saves the rows and enqueues a `deliver_notifications` job in one transaction (the worker publishes it for live delivery)
- [x] Inbox list with cursor pagination, and unread and unseen counts
- [x] Read, seen and archived state for one notification, or for all of them (optionally one category)
- [ ] Bulk updates matched on metadata

### Phase 2: Live delivery (SSE) ✓

- [x] `/v1/inbox/stream` with heartbeats and catch-up on reconnect (`Last-Event-ID` or `?since=`)
- [x] Per-user connection registry and a worker job that delivers to it, over Postgres LISTEN/NOTIFY
- [x] Sync read state across tabs and devices
- [x] Auth for EventSource: the short-lived end-user token in `?token=`
- [x] Presence: who is connected right now, across API instances (`presence` table, shown in the dashboard)
- [x] Worker restarts itself: fatal errors exit the process and a supervisor restarts it with backoff
- [x] Health: a System card in the dashboard (API, database, worker heartbeat, queued/running/retrying/failed jobs, oldest job age), a status dot in the top bar, and a banner when no worker is running
- [ ] Other tabs' open lists refresh after a read or archive (today only their badge updates)
- [ ] `job_key` per send so a retried request without an idempotency key doesn't queue a second job
- [x] One shared stream per browser, to get past the ~6-connection limit with many tabs (done in `@tinypush/js`)
- [x] Broadcasts: a live `toast` event to everyone connected, not stored
- [x] Reconnects spread out: a random `retry:` delay, streams recycled every 4–6 hours, and a staggered drain on shutdown

### Phase 3: Client SDK ✓

- [x] Generated API SDK (`packages/sdk`, used inside this repo and not published) and a demo client app (`apps/client-web`)
- [x] `@tinypush/js`: framework-free core with no React dependency
  - [x] SSE connection with reconnect, catch-up and a connection status
  - [x] `getToken()` callback, called again when the token expires, so apps never handle a 401
  - [x] Small store (list, counts) that any framework can subscribe to
  - [x] One shared stream per browser (leader tab plus `BroadcastChannel`)
  - [x] Actions that update the UI right away and roll back on failure: read, unread, seen, archive, mark all
  - [x] Typed payloads: `createTinyPush<MyPayload>()`
  - [x] Safe to import during SSR
  - [x] Web push: subscribe, unsubscribe and a ready-made service worker
- [x] `@tinypush/react`: thin hooks over the core
  - [x] `<TinyPushProvider client={...}>` and `useTinyPush()`
  - [x] `useInbox({ status, category, limit })`: items, `loadMore`, `hasMore`, loading and error states, and actions
  - [x] `useInboxCounts()`, `useConnectionStatus()` and `usePush()`
  - [x] `useNotificationEvents(cb)` and `useToastEvents(cb)`
- [x] `@tinypush/inbox`: a ready-made bell, popover and inbox. It is a web component, so it isn't tied to React; `<Inbox />` in `@tinypush/react` wraps it
  - [x] Themed with CSS variables and `::part()`
  - [x] Keyboard support and ARIA roles
  - [ ] Focus trap in the popover
  - [ ] `renderItem` and `renderEmpty` slots for custom rendering
- [x] `apps/client-web` runs on the new packages
- [x] Packages published to npm
- [ ] Versioning with changesets
- [x] `@tinypush/node`: server client for sending, with ready-made token handlers for Next.js and Express

### Phase 3b: Docs for developers and LLMs

- [x] Quickstart and guides on [tinypush.app/docs](https://tinypush.app/docs): sending, inbox, web push, alerts and SDK reference
- [x] `llms.txt`: a summary of the site (`apps/landing/src/pages/llms.txt.ts`)
- [x] [`SKILL.md`](https://tinypush.app/SKILL.md): a single integration guide for AI coding agents covering the API, tokens and `@tinypush/js`, with Express and Next.js token routes and common mistakes (covers what `llms-full.txt` was planned for)
- [x] Build-your-own-UI guide: hooks and plain JS, in the inbox guide
- [ ] Full recipes for each stack: Next.js App Router, Express + Vite, Remix, plain JS
- [ ] `npx tinypush init`, which creates a project and adds the token route and provider
- [ ] MCP server so AI agents can add tinypush and send test notifications

### Phase 4: Web push (mostly done)

- [x] Opt-in per notification with `webPush: true`
- [x] VAPID keys for each project (private key encrypted, created on first use for older projects), plus a `push_subscriptions` table
- [x] Push worker (`send_web_push`, its own job) that deletes the subscription on a 404 or 410 response. Other errors are logged but not retried, because a retry would send the push again to browsers that already got it
- [ ] Delay the push about 30 s and skip it if the notification was already read in-app

### Phase 5: Scale

- [ ] Fan-out across servers with Redis pub/sub
- [x] Rate limits for each IP, kept in memory in each process (`global` and a stricter `auth` limit)
- [ ] Rate limits for each organization and each API key, shared across instances
- [x] Retention: the hosted edition deletes notifications past each plan's limit every day. Self-hosted keeps everything
- [ ] Retention setting for self-hosting, and partitioning
- [x] Load-test idle SSE connections: 40,000 in one Node process at about 14 KB each ([write-up](https://tinypush.app/blog/sse-memory-per-connection))
- [ ] Repeat the load test on a real `t4g.micro`, with TLS and Caddy. The Rust gateway is an experiment until it beats Node there
- [ ] Send throughput: about 330 send requests/s on one Postgres, because each send commits a graphile-worker `NOTIFY` and those commits run one at a time, each waiting for its disk flush. Batching recipients is nearly free (about 33k notifications/s at 100 per request). Options when this matters: `synchronous_commit = off` for sends, or waking the worker without a NOTIFY per send.

### Phase 6: Product

- [ ] User preferences (by category and by channel)
- [x] Dashboard: stats by date and category, notification list, user list with online status, send from the UI
- [x] Error alerts sent to a Discord webhook, with dedupe and a cap of 30 an hour
- [x] New sign-ups announced in Discord (same webhook as the alerts), without names or email addresses
- [x] Usage metering, plan limits and billing (hosted edition): Hobby, Pro and Scale through Dodo Payments, with opt-in overages
- [x] Google and GitHub sign-in
- [x] Admin area: organizations, projects, users, logs and suspension
- [x] Sign-up by emailed link and password reset, sent with Resend, or written to the worker's log when Resend isn't set
- [x] Teams: invite people by email, owner and member roles, and several organizations per account
- [ ] Delivery logs
- [ ] Webhooks, digests and scheduled sends
- [x] OpenAPI spec and docs (Scalar at `/docs`)
- [ ] Docker images and one-command self-hosting
- [ ] Email and SMS channels

## Status

**Working:**

- Organizations with teams (email invitations, owner and member roles, switching between organizations), projects, per-project API keys, and login by email and password, Google or GitHub
- Sending in batches, with idempotency keys (24 h, 422 when a key is reused with a different body)
- End-user inbox: tokens, list, counts, read, seen, archive and mark-all
- Live delivery over SSE through the worker, with catch-up on reconnect and badge sync across tabs
- Broadcast toasts to everyone connected
- Sign-up by emailed link and password reset (through Resend, or the worker's log without it)
- Client packages on npm: `@tinypush/js`, `@tinypush/react` and `@tinypush/inbox`
- Presence: who is online, across API instances
- Web push: VAPID keys for each project, subscribe and unsubscribe endpoints, and a push worker that removes dead subscriptions
- Rate limits for each IP, and error alerts sent to Discord
- Hosted edition: plan limits, usage metering, retention and billing
- Docs, `llms.txt` and `SKILL.md` on the landing site
- A worker that restarts itself after a crash, plus cleanup crons for idempotency keys, presence, instances and expired notifications
- System health: a dashboard page and a top-bar status dot showing the API, database, worker and job queue
- Dashboard: stats by date and category, notifications, users with online status, send from the UI
- Demo client app with a live bell and toasts; OpenAPI docs at `/docs`; generated SDK
- 176 tests of the API and the server client, run in parallel, each in its own rolled-back transaction

**Design decision:** every notification takes one path: send → job queue → worker → `pg_notify` → API → SSE. Later channels (web push, email) plug into the worker step. The catch is that live updates need the worker running, so the dashboard shows a banner and a red System dot when no worker is alive.

**Next up, in order:**

1. Refresh other tabs' open lists after a read or archive (Phase 2)
2. Web push: delay the push and skip it if the notification was already read (Phase 4)
3. Docker images and one-command self-hosting (Phase 6)

**Pending, not scheduled:** `job_key` per send, a header-based stream client (keeps the token out of URLs), bulk updates by metadata, rate limits for each organization and API key, and Redis fan-out.

## Capacity on one small instance

These numbers are for the setup in `DEPLOY.md`, which runs the API, the worker, Postgres and Caddy on one instance: a `t4g.micro` (2 vCPU, 1 GB) by default. The API is capped at `MemoryMax=300M` with a 192 MB V8 heap. Only idle SSE connections have been load-tested, on an x86 machine over loopback. The other rows are estimates.

| What                          | Estimate                         | What limits it                                                                               |
| ----------------------------- | -------------------------------- | -------------------------------------------------------------------------------------------- |
| Live SSE connections at once  | under 20,000 at the default caps | API memory: 20,000 idle streams measured ~330 MB, about 14 KB each, plus ~4 KB in the kernel |
| SSE heartbeats (every 15 s)   | ~330 writes/s at 5k connections  | Not a concern                                                                                |
| Send requests                 | ~300/s at peak                   | One commit with a disk flush per send (see Phase 5)                                          |
| Notifications sent in batches | thousands/s                      | Rows are cheap; live fan-out becomes the limit next                                          |
| Live deliveries               | a few hundred to ~1k/s           | One `pg_notify` plus a row load per recipient                                                |
| Inbox reads (list and counts) | a few hundred/s                  | CPU and the 10-connection pool                                                               |

Usually about 5–10% of an app's users are online at once, so one instance can serve roughly **50k–100k monthly active end-users** across all customers.

**Watch for:**

- **Burstable CPU.** A t3/t4g small can only sustain about 20% of each vCPU. Once the CPU credits run out, everything slows down. Watch `CPUCreditBalance`, or turn on unlimited mode.
- **Every client reconnecting at once** after a deploy or restart. Each reconnect verifies a token and runs a catch-up query against the 10-connection pool. The server now spreads this out with a random `retry:` delay and a staggered drain.
- **File limits.** Set `LimitNOFILE=65535` in `tinypush-api.service` instead of relying on the defaults.
- **Presence writes.** The 30 s refresh should stay a single batched upsert for each instance.

**When the instance gets too small, in this order:** raise `MemoryMax`, the V8 heap and the pool size → move to a larger or non-burstable instance (`m7g.large`) → move Postgres to its own instance or RDS → run more API instances behind a load balancer, with Redis fan-out (Phase 5).

## Open questions

- Should organizations be isolated with an `organization_id` column only, or with Postgres row-level security?

## Repository layout

```
apps/api        Express API: Postgres + Drizzle, OpenAPI at /openapi.json, docs at /docs
apps/web        Dashboard (Vite + React): stats, users, notifications, API keys, settings
apps/landing    Landing page, docs and blog (Astro, static)
apps/client-web Demo end-user app: a notification bell and inbox, for testing the client side
packages/js     @tinypush/js, the browser client
packages/node   @tinypush/node, the server client
packages/react  @tinypush/react, hooks and <Inbox />
packages/inbox  @tinypush/inbox, the <tinypush-inbox> web component
packages/sdk    TypeScript client generated from the OpenAPI spec (internal, used by the dashboard)
```

Inside `apps/api/src`:

```
core/       shared by every process: config, db, job contracts, realtime event contract
api/        HTTP process: server entry, app, route layer (http/), feature modules (modules/*)
realtime/   SSE plumbing used by the API process: hub, LISTEN subscriber, SSE writer
worker/     background process: main.ts (entry), supervise.ts (restarts it on crash), tasks/
```

`worker/`, `realtime/` and `core/` must not import from `api/`, and Biome enforces this (`noRestrictedImports`). Code that both processes need goes in `core/`.

### How live delivery works

1. `POST /v1/notifications` saves the rows and enqueues `deliver_notifications`, in one transaction.
2. The worker runs the job and sends `pg_notify('tinypush_realtime', {projectId, userId, notificationIds})`, with one event per recipient and ids only.
3. Every API process `LISTEN`s. Its hub loads the rows and pushes `notification` and `counts` events to that user's open streams, in every tab.
4. Inbox changes (read, seen, archive, mark-all) publish `inbox.changed`, so other tabs update their badge.
5. On reconnect, the browser sends `Last-Event-ID` and the stream replays anything newer.
6. Presence: each API instance records its open streams in the `presence` table and refreshes them every 30s. The dashboard reads it through `/presence`. Rows from an instance that died stop refreshing, are ignored after 90s, and are deleted by the worker every 5 minutes.
7. Health: every API server and worker keeps a row in the `instances` table, refreshed every 15s and removed on a clean shutdown. `/v1/system/health` counts the rows refreshed in the last 45s, times a `select 1`, and reads graphile-worker's `jobs` view. The queue turns to `warn` when a ready job has waited over a minute.

This is an npm workspaces monorepo. Biome runs from the root.

## Setup

### Prerequisites

- Node.js 22 or later
- PostgreSQL 18 or later, running locally (ids use the built-in `uuidv7()`)

### 1. Install dependencies

```bash
npm install
```

### 2. Create the databases

This creates a `tinypush` role (password `tinypush`) and two databases it owns, `tinypush_dev` and `tinypush_test`:

```bash
npm run db:setup -w @tinypush/api   # runs scripts/setup-db.sql as the postgres superuser (needs sudo)
```

If you can't use sudo, run `apps/api/scripts/setup-db.sql` with any superuser, for example `psql -U postgres -h localhost -f apps/api/scripts/setup-db.sql`.

### 3. Configure the environment

```bash
cp apps/api/.env.example apps/api/.env
cp apps/api/.env.test.example apps/api/.env.test
```

| Variable                       | Purpose                                                                                                                      |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `PORT`                         | API port (3000 for dev, 3001 for tests)                                                                                      |
| `DATABASE_URL`                 | Postgres connection string                                                                                                   |
| `JWT_SECRET`                   | Signs dashboard tokens. At least 32 characters; use a random value outside local dev.                                        |
| `ENCRYPTION_KEY`               | Encrypts web push keys in the database. Required and blank in the example file: generate one with `openssl rand -base64 32`. |
| `RESEND_API_KEY`, `EMAIL_FROM` | Sends sign-up links and password resets through Resend. Leave blank to write emails to the worker's log instead.             |
| `EDITION`                      | `self-hosted` has no usage limits or billing. `hosted` turns on plans, limits and retention.                                 |

The values are validated when the API starts, and an invalid value stops it with an error.

### 4. Run migrations

```bash
npm run db:migrate -w @tinypush/api
```

This applies the app's migrations and installs graphile-worker's `graphile_worker` schema. The API needs that schema to enqueue jobs, even before a worker has ever run. (`npm test` migrates the test database by itself.)

### 5. Start

```bash
npm run dev:api       # http://localhost:3000 (API docs at /docs)
npm run worker -w @tinypush/api   # background jobs: delivery + cleanup crons; restarts itself if it crashes
npm run dev:web       # http://localhost:5173 (dashboard; proxies /v1 to the API)
npm run dev:landing   # http://localhost:4321
npm run dev:client    # http://localhost:5174 (demo end-user app with a notification bell)
```

Open the dashboard and sign up. Without Resend set up, the link to set your password is printed in the worker's output, so keep the worker running. Opening it creates your organization and a "Default" project. Then:

1. Create an API key in **Project → API keys**.
2. Send a notification from your backend:

   ```bash
   curl -X POST http://localhost:3000/v1/notifications \
     -H "X-API-Key: tp_..." \
     -H "Content-Type: application/json" \
     -d '{"userIds":["user_1"],"payload":{"title":"Hello"}}'
   ```

3. Check it in **Overview**, **Notifications** or **Users**, or send one straight from the dashboard.
4. Keep the worker running: live updates (the bell and its toasts) go through it.
5. To see the client side, open http://localhost:5174 (`npm run dev:client`). Paste the API key, pick a user id, and use the bell.

## Commands

| Command                                | What it does                                                                                                      |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `npm test`                             | Migrates `tinypush_test`, then runs the API tests in parallel. Each test runs in its own rolled-back transaction. |
| `npm run lint` / `npm run format`      | Checks / fixes the code with Biome                                                                                |
| `npm run sdk`                          | Regenerates `openapi.json` and `packages/sdk` after you change routes                                             |
| `npm run build`                        | Builds every workspace                                                                                            |
| `npm run db:generate -w @tinypush/api` | Generates a migration after you edit `apps/api/src/core/db/schema.ts`                                             |
| `npm run db:studio -w @tinypush/api`   | Opens Drizzle Studio on the dev database                                                                          |

## Troubleshooting

- **`role "…" does not exist` / password errors:** step 2 hasn't run, or `DATABASE_URL` doesn't match the role it created.
- **`schema "graphile_worker" does not exist` when sending:** run `npm run db:migrate -w @tinypush/api`.
- **`function uuidv7() does not exist`:** your Postgres is older than 18.
- **No sign-up or reset email arrives:** the worker sends them, so it must be running. Without `RESEND_API_KEY`, `EMAIL_FROM` and `APP_URL`, they are written to its log instead.
- **The API exits on start with a zod error:** `.env` is missing or a value is invalid (check the `JWT_SECRET` length and that `ENCRYPTION_KEY` is set).
- **The bell doesn't update live / no toast:** the worker isn't running. Start it with `npm run worker -w @tinypush/api`. Queued jobs are delivered when it comes back.
- **The worker keeps restarting:** the supervisor logs `supervisor: worker exited …; restarting in Nms`, and the error just before that line is the cause. The delay doubles up to 30 s while it keeps crashing.
- **TypeScript versions:** the API is checked with TypeScript 7 (`apps/api`). The root pins TypeScript 5 because the SDK generator and Astro still need the TS 5 compiler API.

## License

[MIT](LICENSE)

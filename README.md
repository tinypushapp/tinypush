# tinypush

A self-hosted in-app notification service. **One service and Postgres.**

It stores notifications and pushes them live to the browser. It is a lighter alternative to Knock and Novu. The full design is in [Building an in-app notification service](https://www.atulpatare.in/blog/in-app-notification-service).

## Principles

- **Store first, push second.** The database row is the notification. A live push is only a hint, and a client that misses one catches up from the database.
- **The payload is opaque.** The caller sends rendered JSON, and the service never parses it.
- **Headless.** The service ships a client library and no UI.
- **Few moving parts.** Postgres is required. Redis is added only when more than one server runs.

**Non-goals for now:** workflows, templates, email and SMS, UI components, and native mobile push.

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

The schema is defined in `src/db/schema.ts`.

## API

The full spec is served at `/openapi.json`, with interactive docs at `/docs`.

| Area            | Endpoints                                                                                                            | Auth                                 | Status |
| --------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | ------ |
| Account         | `POST /v1/auth/signup`, `POST /v1/auth/login`, `GET /v1/me`                                                          | none / dashboard JWT                 | ✓      |
| Organization    | `GET`, `PATCH /v1/organization`                                                                                      | dashboard JWT                        | ✓      |
| Projects        | `/v1/projects[/:projectId]` (CRUD)                                                                                   | dashboard JWT                        | ✓      |
| API keys        | `/v1/projects/:projectId/api-keys[/:keyId]`                                                                          | dashboard JWT                        | ✓      |
| Presence        | `GET /v1/projects/:projectId/presence` (who is connected to the live stream right now)                               | dashboard JWT                        | ✓      |
| Dashboard reads | `GET /v1/projects/:projectId/notifications[/:id]`                                                                    | dashboard JWT                        | ✓      |
| Send and manage | `POST`, `GET /v1/notifications`, `GET`, `DELETE /v1/notifications/:id`                                               | project API key                      | ✓      |
| Broadcast       | `POST /v1/notifications/broadcast` (one stored copy per known user, SSE only, no web push)                           | project API key                      | ✓      |
| End-user tokens | `POST /v1/end-user-tokens` (your backend issues a short-lived token for one user)                                    | project API key                      | ✓      |
| End-user inbox  | `GET /v1/inbox/notifications`, `GET /v1/inbox/count`, `PATCH /v1/inbox/notifications/:id`, `POST /v1/inbox/mark-all` | end-user token                       | ✓      |
| Live stream     | `GET /v1/inbox/stream` (Server-Sent Events: `notification` and `counts` events, Last-Event-ID catch-up)              | end-user token (header or `?token=`) | ✓      |
| System health   | `GET /v1/system/health` (API, database, worker heartbeat and job queue; shared by every organization)                | dashboard JWT                        | ✓      |
| Web push        | `GET /v1/inbox/push/config`, `POST /v1/inbox/push/subscriptions`, `POST /v1/inbox/push/unsubscribe`                  | end-user token                       | ✓      |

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
- [ ] HTTP/2 (or one shared stream per browser) to get past the ~6-connection limit with many tabs

### Phase 3: Client SDK

- [x] Generated API SDK (`packages/sdk`) and a demo client app (`apps/client-web`) with a live bell, toasts and a connection dot
- [ ] `@tinypush/js`: framework-free core with no React dependency
  - [ ] SSE connection with reconnect, `Last-Event-ID` catch-up and a connection status
  - [ ] `getToken()` callback, called again when the token expires, so apps never handle a 401
  - [ ] Small store (list, counts) that any framework can subscribe to
  - [ ] One shared stream per browser (leader tab plus `BroadcastChannel`), so many tabs don't open many connections
  - [ ] Actions that update the UI right away and roll back on failure: mark read, seen, archive, mark all
  - [ ] Typed payloads through a generic, e.g. `client<MyPayload>()`
  - [ ] Safe to import during SSR (no `window` access until it connects)
- [ ] `@tinypush/react`: thin hooks over the core
  - [ ] `<TinyPushProvider getToken={...}>`
  - [ ] `useNotifications({ filter, pageSize })`: items, `fetchMore`, `hasMore`, `isLoading`, `error`
  - [ ] `useUnreadCount()`
  - [ ] `useNotificationActions()`: `markRead`, `markAllRead`, `archive`, `delete`
  - [ ] `useNotificationEvent(cb)`: runs on each new arrival (toasts, sounds)
  - [ ] `useConnectionStatus()`: `connected`, `reconnecting` or `offline`
- [ ] `@tinypush/react-ui`: a ready-made bell, popover and inbox, built only on the public hooks
  - [ ] Themed with CSS variables, with no Tailwind or other CSS framework required
  - [ ] `renderItem` and `renderEmpty` slots for custom rendering
  - [ ] Accessible: keyboard navigation, focus trap and ARIA roles
- [ ] Move `apps/client-web` onto the new packages, so the demo also tests them
- [ ] Publish the packages to npm, versioned with changesets

### Phase 3b: Docs for developers and LLMs

- [ ] Quickstart: send from a backend, add a token route, wrap the app in the provider, render `<Inbox />`
- [x] `llms.txt`: a summary of the site, served from the landing page (`apps/landing/src/pages/llms.txt.ts`)
- [ ] `llms-full.txt`: a single self-contained integration guide covering the API, tokens and client packages
- [ ] Recipes for each stack that work when pasted: Next.js App Router, Express + Vite, Remix, plain JS
- [ ] Common mistakes: never send the API key to the browser; create end-user tokens on the server
- [ ] Headless guide: build your own UI on the hooks
- [ ] `npx tinypush init`, which creates a project and adds the token route and provider
- [ ] MCP server so AI agents can add tinypush and send test notifications

### Phase 4: Web push (mostly done)

- [x] VAPID keys for each project (private key encrypted, created on first use for older projects), plus a `push_subscriptions` table
- [x] Push worker (`send_web_push`, its own job) that deletes the subscription on a 404 or 410 response. Other errors are logged but not retried, because a retry would send the push again to browsers that already got it
- [ ] Delay the push about 30 s and skip it if the notification was already read in-app

### Phase 5: Scale

- [ ] Fan-out across servers with Redis pub/sub
- [x] Rate limits for each IP, kept in memory in each process (`global` and a stricter `auth` limit)
- [ ] Rate limits for each organization and each API key, shared across instances
- [ ] Retention policy and partitioning for notifications (only app logs have a retention setting today: `LOG_RETENTION_DAYS`)
- [ ] Load-test SSE, and consider a Rust gateway
- [ ] Send throughput: about 330 send requests/s on one Postgres, because each send commits a graphile-worker `NOTIFY` and those commits run one at a time, each waiting for its disk flush. Batching recipients is nearly free (about 33k notifications/s at 100 per request). Options when this matters: `synchronous_commit = off` for sends, or waking the worker without a NOTIFY per send.

### Phase 6: Product

- [ ] User preferences (by category and by channel)
- [x] Dashboard: stats by date and category, notification list, user list with online status, send from the UI
- [x] Error alerts sent to a Discord webhook, with dedupe and a cap of 30 an hour
- [ ] Delivery logs and invites to join an organization
- [ ] Webhooks, digests and scheduled sends
- [ ] Usage metering and billing
- [x] OpenAPI spec and docs (Scalar at `/docs`)
- [ ] Docker images and one-command self-hosting
- [ ] Email and SMS channels

## Status

**Working:**

- Organizations (one per signup), projects, per-project API keys, email and password login
- Sending in batches, with idempotency keys (24 h, 422 when a key is reused with a different body)
- End-user inbox: tokens, list, counts, read, seen, archive and mark-all
- Live delivery over SSE through the worker, with catch-up on reconnect and sync across tabs
- Presence: who is online, across API instances
- Web push: VAPID keys for each project, subscribe and unsubscribe endpoints, and a push worker that removes dead subscriptions
- Rate limits for each IP, and error alerts sent to Discord
- `llms.txt` on the landing site
- A worker that restarts itself after a crash, plus cleanup crons for idempotency keys, presence and instances
- System health: a dashboard page and a top-bar status dot showing the API, database, worker and job queue
- Dashboard: stats by date and category, notifications, users with online status, send from the UI
- Demo client app with a live bell and toasts; OpenAPI docs at `/docs`; generated SDK
- 99 tests, run in parallel, each in its own rolled-back transaction

**Design decision:** every notification takes one path: send → job queue → worker → `pg_notify` → API → SSE. Later channels (web push, email) plug into the worker step. The catch is that live updates need the worker running, so the dashboard shows a banner and a red System dot when no worker is alive.

**Next up, in order:**

1. `@tinypush/js` and `@tinypush/react` hooks (Phase 3)
2. `@tinypush/react-ui` inbox, and moving `apps/client-web` onto the new packages (Phase 3)
3. Quickstart, `llms-full.txt` and recipes for each stack (Phase 3b)
4. Refresh other tabs' open lists after a read or archive (Phase 2)
5. Web push: delay the push and skip it if the notification was already read (Phase 4)

**Pending, not scheduled:** `job_key` per send, HTTP/2 for many open tabs, delaying web push and skipping it if already read, a header-based stream client (keeps the token out of URLs), bulk updates by metadata, rate limits for each organization and API key, retention, Redis fan-out, Docker.

## Capacity on one small instance

These are estimates for the production setup in `DEPLOY.md`: one `t3.small` or `t4g.small` (2 vCPU, 2 GB) running the API, the worker, Postgres and Caddy. The API is capped at `MemoryMax=400M` with a 256 MB V8 heap and a Postgres pool of 10. **No load test has been run yet** (see Phase 5).

| What                          | Estimate                          | What limits it                                                                          |
| ----------------------------- | --------------------------------- | --------------------------------------------------------------------------------------- |
| Live SSE connections at once  | ~3–5k comfortably, ~8–10k at most | API memory cap (each connection costs about 20–40 KB across Node, the kernel and Caddy) |
| SSE heartbeats (every 15 s)   | ~330 writes/s at 5k connections   | Not a concern                                                                           |
| Send requests                 | ~300/s at peak                    | One commit with a disk flush per send (see Phase 5)                                     |
| Notifications sent in batches | thousands/s                       | Rows are cheap; live fan-out becomes the limit next                                     |
| Live deliveries               | a few hundred to ~1k/s            | One `pg_notify` plus a row load per recipient                                           |
| Inbox reads (list and counts) | a few hundred/s                   | CPU and the 10-connection pool                                                          |

Usually about 5–10% of an app's users are online at once, so one instance can serve roughly **50k–100k monthly active end-users** across all customers.

**Watch for:**

- **Burstable CPU.** A t3/t4g small can only sustain about 20% of each vCPU. Once the CPU credits run out, everything slows down. Watch `CPUCreditBalance`, or turn on unlimited mode.
- **Every client reconnecting at once** after a deploy or restart. Each reconnect verifies a token and runs a catch-up query against the 10-connection pool. The client SDK should add a random delay before reconnecting.
- **File limits.** Set `LimitNOFILE=65535` in `tinypush-api.service` instead of relying on the defaults.
- **Presence writes.** The 30 s refresh should stay a single batched upsert for each instance.

**When the instance gets too small, in this order:** raise `MemoryMax`, the V8 heap and the pool size → move to a larger or non-burstable instance (`m7g.large`) → move Postgres to its own instance or RDS → run more API instances behind a load balancer, with Redis fan-out (Phase 5).

## Open questions

- Should organizations be isolated with an `organization_id` column only, or with Postgres row-level security?
- How long are notifications kept by default?
- ~~Final name~~: decided on **tinypush**. Domain, npm and GitHub availability not checked yet.

## Repository layout

```
apps/api        Express API: Postgres + Drizzle, OpenAPI at /openapi.json, docs at /docs
apps/web        Dashboard (Vite + React): stats, users, notifications, API keys, settings
apps/landing    Landing page (Astro, static)
apps/client-web Demo end-user app: a notification bell and inbox, for testing the client side
packages/sdk    TypeScript client generated from the OpenAPI spec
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

| Variable       | Purpose                                                                               |
| -------------- | ------------------------------------------------------------------------------------- |
| `PORT`         | API port (3000 for dev, 3001 for tests)                                               |
| `DATABASE_URL` | Postgres connection string                                                            |
| `JWT_SECRET`   | Signs dashboard tokens. At least 32 characters; use a random value outside local dev. |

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

Open the dashboard and sign up. This creates your organization and a "Default" project. Then:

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
- **The API exits on start with a zod error:** `.env` is missing or a value is invalid (check `JWT_SECRET` length).
- **The bell doesn't update live / no toast:** the worker isn't running. Start it with `npm run worker -w @tinypush/api`. Queued jobs are delivered when it comes back.
- **The worker keeps restarting:** the supervisor logs `supervisor: worker exited …; restarting in Nms`, and the error just before that line is the cause. The delay doubles up to 30 s while it keeps crashing.
- **TypeScript versions:** the API is checked with TypeScript 7 (`apps/api`). The root pins TypeScript 5 because the SDK generator and Astro still need the TS 5 compiler API.

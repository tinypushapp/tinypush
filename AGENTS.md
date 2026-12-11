# TinyPush Engineering & Architecture Guide (`AGENTS.md`)

## 1. Monorepo Overview & Commands

This is an npm workspaces monorepo:

- `apps/api` (`@tinypush/api`) — Express 5 API + `graphile-worker` background worker + Drizzle/Postgres 18.
- `apps/web` (`@tinypush/web`) — React 19 + Vite developer/admin dashboard.
- `apps/landing` (`@tinypush/landing`) — Astro 7 static marketing/landing page.
- `apps/client-web` (`@tinypush/client-web`) — React 19 + Vite demo end-user app (notification bell, toasts, inbox).
- `packages/sdk` (`@tinypush/sdk`) — Auto-generated TypeScript client from OpenAPI (`npm run sdk`).

### Key Commands

- `npm run dev:api` — Start API (`http://localhost:3000`, docs at `/docs`)
- `npm run worker -w @tinypush/api` — Start background delivery & cleanup worker
- `npm run dev:web` — Start dashboard (`http://localhost:5173`)
- `npm run dev:landing` — Start landing page (`http://localhost:4321`)
- `npm run dev:client` — Start demo client app (`http://localhost:5174`)
- `npm run build` — Build all workspaces (`tsc --noEmit && vite build` / `astro build` / `tsc`)
- `npm run lint` / `npm run format` — Check / fix formatting and lint rules with **Biome**
- `npm run sdk` — Regenerate OpenAPI spec and `@tinypush/sdk`
- `npm run deploy:api` / `deploy:web` / `deploy:landing` / `deploy:all` — Manual production deploys (see `DEPLOY.md`)
- `npm run deploy:server` — Push `deploy/` server config and re-run bootstrap

---

## 2. Project Structure

### `apps/landing` (Astro)

```text
apps/landing/
├── public/
│   └── brand/                  # /brand/icon.png, wordmark-light.svg, wordmark-dark.svg
└── src/
    ├── components/             # Reusable UI pieces (Header, Footer, GlowButton, Accordion)
    ├── layouts/                # BaseLayout.astro (fonts, meta, global styles)
    ├── sections/               # Page sections (Hero, Capabilities, InteractiveDemo, Pricing, FAQ)
    ├── styles/                 # Design tokens & global CSS
    └── pages/
        └── index.astro         # Composes sections in order
```

### `apps/web` (React + Vite — Feature-Based Architecture)

```text
apps/web/src/
├── app/
│   ├── providers/              # AppProviders (QueryClientProvider, Router, etc.)
│   ├── router/                 # Route definitions
│   ├── layouts/                # DashboardLayout, AuthLayout
│   └── App.tsx
├── components/
│   ├── ui/                     # Generic reusable UI primitives (Button, Dialog, Input, DataTable)
│   └── shared/                 # Components shared across multiple features (PageHeader, EmptyState)
├── features/                   # Feature-colocated modules (auth, projects, api-keys, notifications, stats, users, settings)
│   └── <feature>/
│       ├── components/         # Feature-specific UI components
│       ├── hooks/              # Feature hooks (TanStack Query, local coordination)
│       ├── services/           # API operations wrapping @tinypush/sdk
│       ├── schemas/            # Validation schemas
│       ├── types/              # Feature types
│       └── index.ts
├── hooks/                      # Hooks genuinely shared across features (e.g. useDebounce)
├── lib/                        # API client setup (@tinypush/sdk), utils, constants
├── types/                      # Globally shared types
├── styles/                     # Global styles
└── main.tsx
```

**Rule:** Create folders only when they serve a purpose—don't add empty boilerplate directories.

---

## 3. React & TypeScript Engineering Standards

### Core Principles

1. **Separation of concerns:** Keep UI (JSX), state/coordination (custom hooks), and API calls (`*.service.ts` / `@tinypush/sdk`) separate. Never scatter raw `fetch` calls inside large UI components.
2. **Colocation:** Files that change together live together inside `features/<feature>/`.
3. **Simplicity over abstraction:** Extract abstractions only after identifying real reuse.

### File Size & Component Responsibility

- **Single responsibility:** One clear UI responsibility per component (e.g. `Page`, `Header`, `Table`, `Filters`, `FormDialog`, `DeleteDialog`).
- **File length guidelines (signals, not hard limits):**
  - `1–200` lines: Comfortable
  - `200–300` lines: Review complexity
  - `300–500` lines: Consider splitting
  - `500+` lines: Strong candidate for refactoring

### Naming Conventions

- Components: `PascalCase` (`NotificationsTable.tsx`)
- Hooks: `camelCase` with `use` prefix (`useNotifications.ts`)
- Services: `camelCase` (`notifications.service.ts`)
- Utilities: `camelCase` (`formatDate.ts`)
- Types: `PascalCase` (`Notification.ts`)
- Constants: `UPPER_SNAKE_CASE` (`MAX_PAYLOAD_SIZE`)
- Handlers: `handle` prefix (`handleDelete`)
- Booleans: `is`/`has`/`can` prefix (`isLoading`)

### State Management

- **Local UI state:** `useState`
- **Server state:** TanStack Query (`@tanstack/react-query`)
- **URL state:** Search/filters/pagination in URL search params
- **Shared client state:** React Context (or Zustand only if needed)
- **Derived state:** Compute directly during render instead of syncing with `useEffect` + extra `useState`.

### TypeScript & Error Handling

- Strict TypeScript; **avoid `any`** and unnecessary `as` assertions.
- Use `interface` for object/prop contracts and `type` for unions/compositions.
- Every data-driven screen must explicitly handle: **loading**, **error** (with retry), **empty**, and **success** states. Never silently swallow errors.
- Always run `tsc --noEmit` (included in `npm run build` for `@tinypush/web`)—Vite alone does not type-check.

### Tooling & Quality Checks

Before finishing any frontend change:

1. Run `npm run lint` (Biome)
2. Run `npm run build` (includes `tsc --noEmit` + Vite/Astro build)

### Anti-Patterns to Avoid

- 1,000-line monolithic page components
- Dumping everything into a giant global `components/` folder
- Direct API calls inside JSX/presentational components
- Storing derived state in `useState` + `useEffect`
- Premature `React.memo` / `useMemo` / `useCallback` everywhere without a measured need
- Comments explaining _what_ obvious code does (comment _why_ when non-obvious)

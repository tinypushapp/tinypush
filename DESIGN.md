# TinyPush Landing Page Design (`DESIGN.md`)

## 1. Brand & Positioning
- **Product:** TinyPush — a headless in-app notification service (**one service and Postgres**).
- **Model:** Open-source / self-hosted (free) **and** managed cloud (usage-based / tiered billing).
- **Core principles:**
  - *Store first, push second.* The database row is the notification; SSE is a live hint with `Last-Event-ID` catch-up.
  - *Opaque JSON payloads.* Send any rendered JSON; TinyPush never parses or locks you into templates.
  - *Headless.* Ships a REST API, SSE stream, and TypeScript SDK—bring your own UI.
  - *Minimal moving parts.* Postgres is required; Redis is only needed when scaling beyond one API instance.

## 2. Visual System
- **Aesthetic:** Light editorial developer-infra (clean, high-contrast, hairline `1px` borders, zero generic neon/purple gradients).
- **Colors:**
  - Background: `#FFFFFF`
  - Surface / Cards: `#F5F5F4`
  - Dark Surface (Footer / Primary Buttons): `#0A0A0A` / `#000000`
  - Primary Accent: `#FF6700` (matches the dot in `/brand/wordmark-*.svg`)
  - Text Primary: `rgb(0 0 0 / 0.92)`
  - Text Muted: `rgb(0 0 0 / 0.55)`
  - Hairline Borders: `rgb(0 0 0 / 0.08)`
- **Typography:**
  - Display Headings: `Plus Jakarta Sans` (tight tracking `-0.045em`, weight `500`)
  - Body / UI: `Inter`
  - Code / Metrics / Labels: `Geist Mono`
- **Layout Grid:**
  - Centered `max-w-[1152px]` container with subtle `1px` left/right vertical guide borders and `1px` horizontal section dividers.

## 3. Brand Assets (`apps/landing/public/brand/`)
Served at `/brand/...`:
- `/brand/icon.png` — App icon
- `/brand/wordmark-light.svg` (and `.png`) — Black wordmark + `#FF6700` dot (for light navbar)
- `/brand/wordmark-dark.svg` (and `.png`) — White wordmark + `#FF6700` dot (for dark footer)

## 4. Page Sections (`apps/landing`)
1. **Fixed Header**
   - Left: `/brand/wordmark-light.svg`
   - Center: `Docs` (`/docs`), `Pricing` (`#pricing`), `GitHub`
   - Right: `Log In`, `Sign up` (pill CTA)
2. **Hero**
   - Headline: *"In-app notifications. One service and Postgres."* (with `#FF6700` highlight)
   - Subtitle: *"Store notifications in Postgres, stream them live over SSE, and catch up automatically on reconnect."*
   - Primary CTA: `Get started` / `View Docs`
   - Stack badges: Node, TypeScript, React, Postgres
3. **4-Card Capabilities Grid** (*"What TinyPush does."*)
   - Card 1: **Store first, push second** — DB row + job in one Postgres transaction.
   - Card 2: **Live SSE + catch-up** — `Last-Event-ID` / `?since=` replay on reconnect.
   - Card 3: **Multi-tab sync & presence** — Read/archive state syncs across open tabs.
   - Card 4: **Headless & opaque** — Send any JSON payload; render with your own UI.
4. **Interactive Product Tabs + Live Preview**
   - Left tabs: `Send API`, `Live Stream (SSE)`, `End-User Inbox`, `Dashboard`
   - Right panel: Interactive code snippet (`POST /v1/notifications`) paired with a live bell/toast preview.
5. **3-Step Architecture Flow** (*"How TinyPush works."*)
   - Steps: `1. POST /v1/notifications` → `2. Postgres + Worker (pg_notify)` → `3. SSE to open tabs`
   - 3-column strip below: *Single-transaction durability*, *Automatic reconnect catch-up*, *No Redis required*.
6. **Pricing** (`#pricing`)
   - 2-column layout: Headline + CTA on left; clean line-item tiers on right:
     - **Self-Hosted (Open Source):** `Free` *(your own Postgres + server)*
     - **Cloud Free Tier:** `$0` *(starter monthly notifications)*
     - **Cloud Pro:** Usage-based *(managed Postgres, SSE gateway & worker)*
7. **FAQ Accordion**
   - *How is this different from Knock or Novu?*
   - *Why Postgres only (and when do I need Redis)?*
   - *What happens if a user's tab is offline?*
   - *Does it ship UI components or email/SMS?*
8. **Closing CTA & Dark Footer**
   - Closing headline: *"Ship in-app notifications in minutes."*
   - Dark `#000000` footer with `/brand/wordmark-dark.svg`, Product/Resources/Connect columns, and legal links.

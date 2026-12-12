# Writing Blog Posts

Blog posts live in `apps/landing/src/content/blog/` as Markdown (`.md`) files. Each file automatically becomes a static page at `/blog/<filename>` and is included in `sitemap-index.xml`.

## 1. Create a new post

Create a file in `apps/landing/src/content/blog/`, for example:

```text
apps/landing/src/content/blog/my-post-title.md
```

The filename (without `.md`) becomes the URL slug: `/blog/my-post-title`.

## 2. Frontmatter schema

Add YAML frontmatter at the top of the file (validated by `apps/landing/src/content.config.ts`):

```markdown
---

title: "Your post title"
description: "A short 1–2 sentence summary for the blog list and SEO meta."
pubDate: 2026-12-12
tags: ["architecture", "postgres"]
author: "tinypush team"
image: "/blog/my-cover.png"
---

Write your post content in standard **Markdown** here.
```

### Fields

- `title` _(required)_ — Post title shown on `/blog`, the post page, and `<title>`.
- `description` _(required)_ — Summary shown on `/blog`, in "More articles", and in meta/OG tags.
- `pubDate` _(required)_ — Publish date (`YYYY-MM-DD`). Posts are sorted newest-first.
- `tags` _(optional, default `[]`)_ — Array of lowercase tag strings.
- `author` _(optional, default `"tinypush team"`)_ — Author name shown in the post header.
- `image` _(optional)_ — Custom Open Graph / Twitter preview image path (defaults to `/og-image.png`).

## 3. Headings & Table of Contents

`##` and `###` headings in your Markdown are automatically extracted into the sticky **On this page** sidebar on `/blog/<slug>`.

## 4. Images

- Put static images in `apps/landing/public/blog/` and reference them as `![Alt text](/blog/image-name.png)`.
- For social previews, set `image: "/blog/image-name.png"` in frontmatter.

## 5. Preview & Verify

Run the landing dev server:

```bash
npm run dev:landing
```

Before committing, run lint and build:

```bash
npm run lint
npm run build -w @tinypush/landing
```

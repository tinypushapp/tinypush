import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

const changelog = defineCollection({
	loader: glob({ pattern: "**/*.md", base: "./src/content/changelog" }),
	schema: z.object({
		title: z.string(),
		date: z.coerce.date(),
	}),
});

const blog = defineCollection({
	loader: glob({ pattern: "**/*.md", base: "./src/content/blog" }),
	schema: z.object({
		title: z.string(),
		description: z.string(),
		pubDate: z.coerce.date(),
		category: z.string().default("Engineering"),
		tags: z.array(z.string()).default([]),
		author: z.string().default("tinypush team"),
		image: z.string().optional(),
		pinned: z.boolean().default(false),
	}),
});

const docs = defineCollection({
	loader: glob({ pattern: "**/*.mdx", base: "./src/content/docs" }),
	schema: z.object({
		title: z.string(),
		description: z.string(),
		section: z.enum(["Get started", "Guides", "Concepts", "Reference"]),
		order: z.number(),
	}),
});

const alternatives = defineCollection({
	loader: glob({ pattern: "**/*.mdx", base: "./src/content/alternatives" }),
	schema: z.object({
		competitor: z.string(),
		metaTitle: z.string(),
		metaDescription: z.string(),
		heading: z.string(),
		summary: z.string(),
		cardSummary: z.string(),
		order: z.number(),
		/** When the competitor's prices and features were last checked. Shown on the page. */
		lastChecked: z.coerce.date(),
		sources: z.array(z.object({ label: z.string(), url: z.string().url() })),
		faqs: z.array(z.object({ q: z.string(), a: z.string() })),
	}),
});

// Package READMEs are the single source for the SDK reference pages.
const sdk = defineCollection({
	loader: glob({ pattern: "*/README.md", base: "../../packages" }),
});

export const collections = { alternatives, changelog, blog, docs, sdk };

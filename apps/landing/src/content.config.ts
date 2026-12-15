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

// Package READMEs are the single source for the SDK reference pages.
const sdk = defineCollection({
	loader: glob({ pattern: "*/README.md", base: "../../packages" }),
});

export const collections = { changelog, blog, docs, sdk };

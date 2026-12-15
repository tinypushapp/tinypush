import { getCollection } from "astro:content";
import { SDK_PAGES } from "./sdkPages";
import { API_DOCS_URL } from "./site";

export interface SearchEntry {
	/** Page URL, with #anchor for a section. */
	href: string;
	page: string;
	/** Section heading; empty for the page itself. */
	heading: string;
	text: string;
}

/** Same ids as Astro's heading anchors (github-slugger) for plain headings. */
function createSlugger() {
	const seen = new Map<string, number>();
	return (heading: string) => {
		const base = heading
			.toLowerCase()
			.replace(/[^\p{L}\p{N}\s_-]/gu, "")
			.replace(/\s/g, "-");
		const count = seen.get(base) ?? 0;
		seen.set(base, count + 1);
		return count ? `${base}-${count}` : base;
	};
}

function plainText(markdown: string): string {
	return markdown
		.replace(/^(import|export)\s[\s\S]*?;\s*$/gm, "")
		.replace(/```[\s\S]*?```/g, " ")
		.replace(/<[^>]+>/g, " ")
		.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(/[`*_>|#]/g, "")
		.replace(/\{[A-Z_]+\}/g, "")
		.replace(/-{3,}/g, " ")
		.replace(/\s+/g, " ")
		.trim();
}

/** Splits a page into one entry for its intro and one per ## / ### section. */
function sections(
	href: string,
	page: string,
	description: string,
	body: string,
): SearchEntry[] {
	const slug = createSlugger();
	const parts = body
		.replace(/```[\s\S]*?```/g, (m) => m.replace(/^#/gm, ""))
		.split(/^#{2,3}\s+(.+)$/m);
	const entries: SearchEntry[] = [
		{
			href,
			page,
			heading: "",
			text: `${description} ${plainText(parts[0] ?? "")}`.trim(),
		},
	];
	for (let i = 1; i < parts.length; i += 2) {
		const heading = (parts[i] ?? "").replace(/[`*]/g, "").trim();
		entries.push({
			href: `${href}#${slug(heading)}`,
			page,
			heading,
			text: plainText(parts[i + 1] ?? ""),
		});
	}
	return entries;
}

export async function buildSearchIndex(): Promise<SearchEntry[]> {
	const docs = await getCollection("docs");
	const readmes = await getCollection("sdk");
	const entries: SearchEntry[] = [];

	for (const doc of docs) {
		const href = doc.id === "index" ? "/docs" : `/docs/${doc.id}`;
		entries.push(
			...sections(href, doc.data.title, doc.data.description, doc.body ?? ""),
		);
	}

	for (const page of SDK_PAGES) {
		const readme = readmes.find((r) => r.id.split("/")[0] === page.slug);
		const body = (readme?.body ?? "").replace(/^# .*\n+/, "");
		entries.push(
			...sections(`/docs/sdk/${page.slug}`, page.title, page.description, body),
		);
	}

	entries.push({
		href: API_DOCS_URL,
		page: "API reference",
		heading: "",
		text: "Every endpoint, request and response: notifications, broadcast, end-user tokens, inbox, stream, web push subscriptions.",
	});

	return entries;
}

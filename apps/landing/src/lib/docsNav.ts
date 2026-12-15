import { getCollection } from "astro:content";
import { SDK_PAGES } from "./sdkPages";

const SECTIONS = [
	"Get started",
	"Guides",
	"SDKs",
	"Concepts",
	"Reference",
] as const;

export interface DocLink {
	href: string;
	title: string;
}

/** Sidebar from the docs collection, plus pages that are not MDX. */
export async function getDocsNav() {
	const docs = (await getCollection("docs")).sort(
		(a, b) => a.data.order - b.data.order,
	);
	const extra: Record<string, DocLink[]> = {
		SDKs: SDK_PAGES.map((p) => ({
			href: `/docs/sdk/${p.slug}`,
			title: p.title,
		})),
	};
	const groups = SECTIONS.map((section) => ({
		section,
		links: [
			...docs
				.filter((d) => d.data.section === section)
				.map((d) => ({
					href: d.id === "index" ? "/docs" : `/docs/${d.id}`,
					title: d.data.title,
				})),
			...(extra[section] ?? []),
		],
	})).filter((g) => g.links.length > 0);
	const flat = groups.flatMap((g) => g.links);
	return { groups, flat };
}

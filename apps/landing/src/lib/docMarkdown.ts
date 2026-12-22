import { API_DOCS_URL, DASHBOARD_URL, EXAMPLE_API_URL } from "./site";
import * as SNIPPETS from "./snippets";

const SNIPPET_LANG: Record<string, string> = {
	ENV: "bash",
	SEND_CURL: "bash",
	SEND_PYTHON: "python",
	SEND_BASH: "bash",
	INSTALL_BASH: "bash",
	SITE_DOWN_BASH: "bash",
	DISK_BASH: "bash",
	BUILD_FAILED_YAML: "yaml",
	TOKEN_NODE: "js",
	BROWSER_INBOX: "html",
	PERSONAL_INBOX: "js",
	STREAM_CURL: "bash",
	STREAM_NODE: "js",
	STREAM_PYTHON: "python",
};

function renderSnippet(name: string): string {
	const value = (SNIPPETS as Record<string, unknown>)[name];
	if (
		value &&
		typeof value === "object" &&
		"code" in value &&
		typeof value.code === "string"
	) {
		const lang = SNIPPET_LANG[name] ?? "";
		const label =
			"label" in value && typeof value.label === "string" ? value.label : "";
		const comment = label ? `<!-- ${label} -->\n` : "";
		return `${comment}\`\`\`${lang}\n${value.code}\n\`\`\``;
	}
	return "";
}

/**
 * Resolves a docs MDX source body into clean, self-contained Markdown so
 * "Copy for AI" gives AI assistants runnable snippets rather than JSX tags.
 */
export function resolveDocMarkdown({
	title,
	description,
	body,
	siteOrigin = "https://tinypush.app",
}: {
	title: string;
	description: string;
	body: string;
	siteOrigin?: string;
}): string {
	const md = body
		.replace(/\r\n/g, "\n")
		.replace(/^import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, "")
		.replace(/^export\s+const\s+\w+\s*=\s*[\s\S]*?;\s*$/gm, "")
		.replace(/<CodeBlock\s+snippet=\{([A-Z0-9_]+)\}\s*\/>/g, (_, name) =>
			renderSnippet(name),
		)
		.replace(
			/<CodeBlock\s+label="([^"]*)"\s+code=\{`([\s\S]*?)`\}\s*\/>/g,
			(_, label, code) => `<!-- ${label} -->\n\`\`\`\n${code}\n\`\`\``,
		)
		.replace(
			/<CodeBlock\s+label="SKILL\.md"\s+code=\{skillContent\}\s*\/>/g,
			`See full SKILL.md at ${siteOrigin}/SKILL.md`,
		)
		.replace(
			/<a\s+href=\{DASHBOARD_URL\}[^>]*>([\s\S]*?)<\/a>/g,
			`[$1](${DASHBOARD_URL})`,
		)
		.replace(/\{DASHBOARD_URL\}/g, DASHBOARD_URL)
		.replace(/\{EXAMPLE_API_URL\}/g, EXAMPLE_API_URL)
		.replace(/\{API_DOCS_URL\}/g, API_DOCS_URL)
		.replace(/\{SKILL_URL\}/g, `${siteOrigin}/SKILL.md`)
		.replace(/\{LLMS_URL\}/g, `${siteOrigin}/llms.txt`)
		.replace(/\n{3,}/g, "\n\n")
		.trim();

	return `# ${title}

> ${description}

Full AI agent skill: ${siteOrigin}/SKILL.md

${md}
`;
}

import { getEndpoints } from "./openapi";
import { API_DOCS_URL, DASHBOARD_URL, EXAMPLE_API_URL } from "./site";
import * as SNIPPETS from "./snippets";

const SNIPPET_LANG: Record<string, string> = {
	ENV: "bash",
	SEND_CURL: "bash",
	SEND_NODE: "js",
	SEND_PYTHON: "python",
	SEND_BASH: "bash",
	TOKEN_NODE: "js",
	BROWSER_INBOX: "js",
	BROWSER_PUSH: "js",
	SERVICE_WORKER: "js",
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

/** Clean Markdown representation of /docs/api-reference for "Copy for AI". */
export function buildApiReferenceMarkdown(
	siteOrigin = "https://tinypush.app",
): string {
	const endpoints = getEndpoints();
	const formatGroup = (
		title: string,
		intro: string,
		auth: "apiKey" | "endUser",
	) => {
		const items = endpoints.filter((e) => e.auth === auth);
		const body = items
			.map((e) => {
				const table =
					e.fields.length > 0
						? `\n\n| Field | In | Type | Required | Description |\n| --- | --- | --- | --- | --- |\n${e.fields
								.map(
									(f) =>
										`| \`${f.name}\` | ${f.in} | \`${f.type.replace(/\|/g, "\\|")}\` | ${f.required ? "yes" : "no"} | ${f.description.replace(/\|/g, "\\|").replace(/\n+/g, " ")} |`,
								)
								.join("\n")}`
						: "";
				return `### ${e.method} \`${e.path}\`\n\n${e.summary}${table}\n\nSuccess: \`${e.success}\``;
			})
			.join("\n\n");
		return `## ${title}\n\n${intro}\n\n${body}`;
	};

	return `# API reference

> Every tinypush endpoint you integrate with: parameters, request bodies and auth.

Base URL: \`${EXAMPLE_API_URL}\`
OpenAPI spec: ${EXAMPLE_API_URL}/openapi.json
Interactive reference: ${API_DOCS_URL}
Agent skill: ${siteOrigin}/SKILL.md

${formatGroup("Server endpoints (API key)", "Call these from your backend, scripts or CI with the X-API-Key header.", "apiKey")}

${formatGroup("Browser endpoints (end-user token)", "Call these from the browser with Authorization: Bearer <token>, where the token comes from POST /v1/end-user-tokens.", "endUser")}
`;
}

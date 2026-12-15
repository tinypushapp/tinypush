/** Minutes to read a Markdown body at ~220 words a minute; code blocks count less. */
export function readingTime(markdown = ""): string {
	const prose = markdown.replace(/```[\s\S]*?```/g, (code) =>
		" word".repeat(Math.ceil(code.split(/\s+/).length / 3)),
	);
	const words = prose.split(/\s+/).filter(Boolean).length;
	return `${Math.max(1, Math.round(words / 220))} min read`;
}

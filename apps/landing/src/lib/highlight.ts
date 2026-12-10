/**
 * Tiny build-time highlighter for the bash/JS/JSON snippets on the landing page.
 * Not a real parser: it only needs to look right for the handful of snippets we ship.
 */
const TOKEN = new RegExp(
	[
		/(?<comment>(?<=^|\s)(?:\/\/|#)[^\n]*)/.source,
		/(?<key>"[^"\\\n]*"(?=\s*:))/.source,
		/(?<string>"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`)/.source,
		/(?<keyword>\b(?:const|let|await|new|return|if|async|function|true|false|null)\b)/
			.source,
		/(?<command>\bcurl\b)/.source,
		/(?<flag>(?<=\s)-{1,2}[A-Za-z][\w-]*)/.source,
		/(?<variable>\$[A-Z_]+)/.source,
		/(?<number>\b\d+\b)/.source,
		/(?<call>\b[A-Za-z_]\w*(?=\())/.source,
	].join("|"),
	"gm",
);

const escapeHtml = (text: string) =>
	text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function highlight(code: string): string {
	let html = "";
	let last = 0;
	for (const match of code.matchAll(TOKEN)) {
		const kind = Object.entries(match.groups ?? {}).find(([, v]) => v)?.[0];
		html += escapeHtml(code.slice(last, match.index));
		html += `<span class="tok-${kind}">${escapeHtml(match[0])}</span>`;
		last = match.index + match[0].length;
	}
	return html + escapeHtml(code.slice(last));
}

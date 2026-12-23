import react from "@vitejs/plugin-react";
import {
	defineConfig,
	type HtmlTagDescriptor,
	loadEnv,
	type Plugin,
} from "vite";

/**
 * Puts in the HTML what the browser would otherwise find out late: the code for
 * the page being opened (split in routes.tsx) and the API's origin. Not the
 * fonts: preloading them delays the code, and so the first paint, by as much.
 */
const earlyHints = (apiUrl: string | undefined): Plugin => ({
	name: "early-hints",
	apply: "build",
	transformIndexHtml: {
		order: "post",
		handler: (_html, { bundle }) => {
			const chunks = Object.values(bundle ?? {}).filter(
				(f) => f.type === "chunk",
			);
			const main = chunks.find((c) => c.isEntry);
			/** The page's chunk and what it imports that the HTML doesn't already load. */
			const needs = (entry: string) => {
				const page = chunks.find((c) => c.facadeModuleId?.endsWith(entry));
				if (!page || !main)
					throw new Error(`early-hints: no chunk for ${entry}`);
				const loaded = [main.fileName, ...main.imports];
				return JSON.stringify(
					[page.fileName, ...page.imports]
						.filter((f) => !loaded.includes(f))
						.map((f) => `/${f}`),
				);
			};
			const hints: HtmlTagDescriptor[] = [
				{
					// Signed in or not decides which page is needed. A wrong guess only
					// costs the download, the right page still loads.
					tag: "script",
					children: `for (const href of localStorage.getItem("tinypush.token") ? ${needs("/router/consolePages.ts")} : ${needs("/features/auth/index.ts")}) {
	const l = document.createElement("link");
	l.rel = "modulepreload";
	l.href = href;
	document.head.append(l);
}`,
				},
			];
			if (apiUrl)
				hints.unshift({
					tag: "link",
					attrs: { rel: "preconnect", href: apiUrl, crossorigin: "" },
				});
			return hints.map((tag) => ({ ...tag, injectTo: "head" as const }));
		},
	},
});

export default defineConfig(({ mode }) => ({
	plugins: [react(), earlyHints(loadEnv(mode, process.cwd()).VITE_API_URL)],
	build: {
		// One small stylesheet. Split per page, the order rules apply in would
		// depend on which pages were opened before.
		cssCodeSplit: false,
		rolldownOptions: {
			output: {
				codeSplitting: {
					groups: [
						// Changes only when dependencies do, so it stays cached over deploys.
						{ name: "vendor", test: /node_modules/ },
					],
				},
			},
		},
	},
	server: {
		port: 5173,
		// Same-origin API calls in dev; no CORS needed.
		proxy: { "/v1": "http://localhost:3000" },
	},
}));

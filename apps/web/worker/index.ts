interface Env {
	ASSETS: { fetch(request: Request): Promise<Response> };
}

/**
 * Runs only for requests that match no file and aren't page visits; Cloudflare
 * answers the rest itself.
 *
 * While a deploy spreads, a server that is behind can be asked for a new file.
 * Without this it answers with index.html, under the /assets/ rule in _headers:
 * browsers would keep that HTML as the script for a year.
 */
export default {
	async fetch(request: Request, env: Env): Promise<Response> {
		if (new URL(request.url).pathname.startsWith("/assets/"))
			return new Response("Not found", {
				status: 404,
				headers: { "Cache-Control": "no-store" },
			});
		return env.ASSETS.fetch(request);
	},
};

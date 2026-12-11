import { client } from "./gen/client.gen.js";

export * from "./gen/index.js";
export { client };

export interface TinypushOptions {
	/** API origin, e.g. https://api.example.com. Empty string = same origin. */
	baseUrl: string;
	/** Dashboard JWT, for user endpoints. Read on every request. */
	token?: () => string | null | undefined;
	/** Project API key (tp_...), for server-to-server endpoints. */
	apiKey?: () => string | null | undefined;
}

/** Configures the shared client used by every generated function. */
export function configure({ baseUrl, token, apiKey }: TinypushOptions) {
	client.setConfig({
		baseUrl,
		auth: (scheme) =>
			(scheme.type === "apiKey" ? apiKey?.() : token?.()) ?? undefined,
	});
}

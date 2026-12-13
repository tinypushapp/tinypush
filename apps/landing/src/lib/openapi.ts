/**
 * Reads the OpenAPI spec that `npm run sdk` writes, so the API reference in
 * the docs changes whenever the API does. Only the integration surface is
 * shown: endpoints called with an API key or an end-user token.
 */
import spec from "../../../../packages/sdk/openapi.json";

type Json = Record<string, unknown>;

interface Schema {
	type?: string | string[];
	description?: string;
	enum?: unknown[];
	items?: Schema;
	properties?: Record<string, Schema>;
	required?: string[];
	anyOf?: Schema[];
	format?: string;
	maximum?: number;
	maxItems?: number;
	default?: unknown;
}

export interface Field {
	name: string;
	in: string;
	type: string;
	required: boolean;
	description: string;
}

export interface Endpoint {
	id: string;
	method: string;
	path: string;
	summary: string;
	auth: "apiKey" | "endUser";
	fields: Field[];
	success: string;
}

export function typeOf(s: Schema | undefined): string {
	if (!s) return "any";
	if (s.enum) return s.enum.map((v) => JSON.stringify(v)).join(" | ");
	if (s.anyOf) return s.anyOf.map(typeOf).join(" | ");
	if (s.type === "array") return `${typeOf(s.items)}[]`;
	if (s.type === "object" && !s.properties) return "object";
	if (Array.isArray(s.type)) return s.type.join(" | ");
	return s.format ? `${s.type} (${s.format})` : (s.type ?? "any");
}

const describe = (s: Schema) =>
	[
		s.description,
		s.maxItems !== undefined && `Max ${s.maxItems} items.`,
		s.default !== undefined && `Default ${JSON.stringify(s.default)}.`,
	]
		.filter(Boolean)
		.join(" ");

export function getEndpoints(): Endpoint[] {
	const out: Endpoint[] = [];
	for (const [path, methods] of Object.entries(
		spec.paths as Record<string, Record<string, Json>>,
	)) {
		for (const [method, op] of Object.entries(methods)) {
			const security = (op.security as Json[] | undefined) ?? [];
			const scheme = Object.keys(security[0] ?? {})[0];
			const auth =
				scheme === "apiKey"
					? "apiKey"
					: scheme === "endUserJwt"
						? "endUser"
						: null;
			if (!auth) continue;

			const fields: Field[] = (
				(op.parameters as {
					name: string;
					in: string;
					required: boolean;
					schema: Schema;
				}[]) ?? []
			).map((p) => ({
				name: p.name,
				in: p.in,
				type: typeOf(p.schema),
				required: p.required,
				description: describe(p.schema),
			}));

			const body = (op.requestBody as Json | undefined)?.content as
				| Record<string, { schema: Schema }>
				| undefined;
			const bodySchema = body?.["application/json"]?.schema;
			for (const [name, prop] of Object.entries(bodySchema?.properties ?? {})) {
				fields.push({
					name,
					in: "body",
					type: typeOf(prop),
					required: (bodySchema?.required ?? []).includes(name),
					description: describe(prop),
				});
			}

			const responses = Object.keys((op.responses as Json) ?? {});
			out.push({
				id: `${method}-${path}`.replace(/[^\w]+/g, "-").replace(/-+$/, ""),
				method: method.toUpperCase(),
				path,
				summary: String(op.summary ?? ""),
				auth,
				fields,
				success: responses.find((r) => r !== "default") ?? "200",
			});
		}
	}
	return out;
}

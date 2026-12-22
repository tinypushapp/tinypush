import { z } from "zod";
import { type AnyRoute, successStatus } from "./route.js";

type Json = Record<string, unknown>;

const toSchema = (schema: z.ZodType, io: "input" | "output") =>
	z.toJSONSchema(schema, {
		io,
		target: "openapi-3.0",
		unrepresentable: "any",
		override: ({ zodSchema, jsonSchema }) => {
			// Dates are sent as ISO strings.
			if (zodSchema._zod.def.type === "date") {
				jsonSchema.type = "string";
				jsonSchema.format = "date-time";
			}
		},
	}) as Json;

function parameters(
	schema: z.ZodType | undefined,
	where: "path" | "query" | "header",
) {
	if (!schema) return [];
	const s = toSchema(schema, "input") as {
		properties?: Record<string, Json>;
		required?: string[];
	};
	return Object.entries(s.properties ?? {}).map(([name, prop]) => ({
		name,
		in: where,
		required: where === "path" || (s.required ?? []).includes(name),
		schema: prop,
	}));
}

const security = {
	none: [],
	user: [{ userJwt: [] }],
	admin: [{ userJwt: [] }],
	apiKey: [{ apiKey: [] }],
	endUser: [{ endUserJwt: [] }],
};

export function buildOpenApi(routes: AnyRoute[]) {
	const paths: Record<string, Record<string, Json>> = {};
	for (const r of routes) {
		const path = r.path.replace(/:(\w+)/g, "{$1}");
		const status = r.stream ? 200 : r.redirect ? 302 : successStatus(r);
		paths[path] ??= {};
		paths[path][r.method] = {
			operationId: r.handler.name,
			summary: r.summary,
			...(r.ownerOnly && { description: "Organization owners only." }),
			tags: r.tags,
			security: security[r.auth as keyof typeof security],
			parameters: [
				...parameters(r.params, "path"),
				...parameters(r.query, "query"),
			],
			...(r.body && {
				requestBody: {
					required: true,
					content: {
						"application/json": { schema: toSchema(r.body, "input") },
					},
				},
			}),
			responses: {
				[status]: r.stream
					? {
							description: "Server-Sent Events stream",
							content: { "text/event-stream": { schema: { type: "string" } } },
						}
					: r.redirect
						? { description: "Redirect" }
						: r.response
							? {
									description: "Success",
									content: {
										"application/json": {
											schema: toSchema(r.response, "output"),
										},
									},
								}
							: { description: "No content" },
				default: {
					description: "Error",
					content: {
						"application/json": {
							schema: { $ref: "#/components/schemas/Error" },
						},
					},
				},
			},
		};
	}

	return {
		openapi: "3.0.3",
		info: { title: "tinypush API", version: "1.0.0" },
		paths,
		components: {
			securitySchemes: {
				userJwt: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
				apiKey: { type: "apiKey", in: "header", name: "X-API-Key" },
				endUserJwt: {
					type: "http",
					scheme: "bearer",
					bearerFormat: "JWT",
					description: "End-user token from POST /v1/end-user-tokens",
				},
			},
			schemas: {
				Error: {
					type: "object",
					required: ["error"],
					properties: {
						error: { type: "string" },
						issues: { type: "array", items: {} },
					},
				},
			},
		},
	};
}

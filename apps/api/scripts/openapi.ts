// Writes openapi.json for client generators, e.g.
//   npx @hey-api/openapi-ts -i packages/sdk/openapi.json -o client
import { writeFileSync } from "node:fs";
import { openApiDocument } from "../src/api/app.js";

writeFileSync(
	"../../packages/sdk/openapi.json",
	`${JSON.stringify(openApiDocument, null, 2)}\n`,
);
console.log("wrote packages/sdk/openapi.json");
process.exit(0);

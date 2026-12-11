// Grants (or with --revoke, removes) super-admin rights. Admin rights live
// only in the database; run this on the server to create the first admin,
// then manage the rest from the dashboard's admin console.
//   npm run admin:promote -w @tinypush/api -- you@example.com [--revoke]
import { eq } from "drizzle-orm";
import { rootDb, schema, sqlClient } from "../src/core/db/index.js";

const args = process.argv.slice(2);
const email = args.find((a) => !a.startsWith("--"))?.toLowerCase();
const role = args.includes("--revoke") ? "member" : "admin";
if (!email) {
	console.error("usage: admin:promote -- <email> [--revoke]");
	process.exit(1);
}

const updated = await rootDb
	.update(schema.users)
	.set({ role })
	.where(eq(schema.users.email, email))
	.returning({ email: schema.users.email });
await sqlClient.end();

if (!updated.length) {
	console.error(`no user with email ${email}; sign up first`);
	process.exit(1);
}
console.log(
	`${email} is now ${role === "admin" ? "a super admin" : "a member"}`,
);

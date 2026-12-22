// Production migrations: applies drizzle/*.sql (same journal as `drizzle-kit
// migrate`) and graphile-worker's schema. Compiled to dist/, so the runtime
// image needs no dev dependencies.
//   node dist/scripts/migrate.js
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { runMigrations } from "graphile-worker";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

// dist/scripts/migrate.js -> <app>/drizzle
const migrationsFolder = fileURLToPath(
	new URL("../../drizzle", import.meta.url),
);
const client = postgres(url, { max: 1, onnotice: () => {} });
await migrate(drizzle(client), { migrationsFolder });
// Accounts created by a release from before memberships (after a rollback, or
// while this one was starting) would otherwise be locked out.
await client`
	insert into memberships (organization_id, user_id, role, created_at)
	select u.organization_id, u.id, 'owner', u.created_at from users u
	where not exists (select 1 from memberships m where m.user_id = u.id)`;
await client.end();
console.log("database schema is up to date");

await runMigrations({ connectionString: url });
console.log("graphile-worker schema is up to date");

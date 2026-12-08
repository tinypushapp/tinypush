// Installs/updates graphile-worker's schema. The API needs it to enqueue jobs,
// even before a worker has ever started. Run by `db:migrate`.
import { runMigrations } from "graphile-worker";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is not set");
await runMigrations({ connectionString });
console.log("graphile-worker schema is up to date");

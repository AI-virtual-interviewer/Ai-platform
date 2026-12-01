/**
 * Standalone migration runner.
 *
 * Runs as a one-shot container before the API starts:
 *   docker compose run --rm api node dist/db/migrate.js
 *
 * This uses drizzle-orm's programmatic migrator rather than `drizzle-kit
 * migrate` on purpose. drizzle-kit is a devDependency and the runtime image is
 * built with `npm ci --production`, so the CLI simply is not there. drizzle-orm
 * is a production dependency, so this is.
 *
 * Applied migrations are tracked in the `drizzle.__drizzle_migrations` table,
 * which the migrator creates on first run. Re-running is a no-op.
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("[migrate] DATABASE_URL is not set — refusing to run");
  process.exit(1);
}

// Resolve relative to this file rather than the working directory: the compiled
// migrate.js lives in dist/db/, and the Dockerfile copies the .sql files next
// to it. Using cwd here would break the moment the container is run from
// anywhere other than /app.
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), "migrations");

// max: 1 — migrations must run in order on a single connection. Letting the
// pool open several would allow two statements to interleave.
const client = postgres(connectionString, { max: 1 });

try {
  console.log(`[migrate] applying migrations from ${migrationsFolder}`);
  await migrate(drizzle(client), { migrationsFolder });
  console.log("[migrate] database is up to date");
} catch (err) {
  console.error("[migrate] FAILED:", err);
  // Non-zero exit stops the deploy before the new image is started.
  process.exitCode = 1;
} finally {
  await client.end();
}

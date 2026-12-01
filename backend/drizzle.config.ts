import { defineConfig } from "drizzle-kit";
import { config } from "dotenv";

// The single .env lives at the repo root, not in backend/. Match what
// src/server.ts does -- plain `dotenv/config` resolves against the working
// directory, so running `npm run db:migrate` from backend/ silently left
// DATABASE_URL undefined. Harmless for `generate` (which never connects),
// fatal for `migrate` and `push`.
config({ path: "../.env" });

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./src/db/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
});

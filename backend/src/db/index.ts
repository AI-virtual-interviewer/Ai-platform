import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.js";

const connectionString = process.env.DATABASE_URL || "postgresql://interview:interview_secret@localhost:5432/interview_platform";

const client = postgres(connectionString);
export const db = drizzle(client, { schema });

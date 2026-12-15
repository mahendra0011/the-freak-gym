import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { loadEnv } from "./env.mjs";

loadEnv();

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL missing (.env.local me daalo)");
  process.exit(1);
}

/** Neon URLs carry channel_binding=require, which postgres.js rejects. */
function pgUrl(raw) {
  try {
    const u = new URL(raw);
    u.searchParams.delete("channel_binding");
    return u.toString();
  } catch {
    return raw;
  }
}

const client = postgres(pgUrl(process.env.DATABASE_URL), { max: 1, prepare: false });
try {
  await migrate(drizzle(client), { migrationsFolder: "./lib/db/migrations" });
  console.log("✓ migrations applied");
} finally {
  await client.end();
}

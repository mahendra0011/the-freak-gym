import { readFileSync } from "node:fs";
import postgres from "postgres";
import { loadEnv } from "./env.mjs";

loadEnv();

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL missing (.env.local me daalo)");
  process.exit(1);
}

const client = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
try {
  const sql = readFileSync(new URL("../lib/db/rls.sql", import.meta.url), "utf8");
  await client.unsafe(sql);
  console.log("✓ RLS policies applied");
} finally {
  await client.end();
}

import { readFileSync } from "node:fs";
import postgres from "postgres";
import { loadEnv } from "./env.mjs";

loadEnv();

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL missing (.env.local me daalo)");
  process.exit(1);
}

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
  const sql = readFileSync(new URL("../lib/db/rls.sql", import.meta.url), "utf8");
  await client.unsafe(sql);
  console.log("✓ RLS policies applied");
} finally {
  await client.end();
}

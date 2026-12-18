import { drizzle } from "drizzle-orm/postgres-js";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { sql } from "drizzle-orm";
import postgres from "postgres";
import * as schema from "./schema";

export type Db = PostgresJsDatabase<typeof schema>;

let client: ReturnType<typeof postgres> | null = null;
let db: Db | null = null;

export function isDbConfigured() {
  return Boolean(process.env.DATABASE_URL);
}

/**
 * Lazy singleton: nothing connects at import/build time.
 * Returns null when DATABASE_URL is missing so pages can still build.
 */
/**
 * Neon URLs carry `channel_binding=require`, which postgres.js rejects at
 * startup ("channel_binding require is not supported"). Strip it — TLS is
 * still enforced by sslmode=require in the URL.
 */
function pgConnectionUrl(raw: string): string {
  try {
    const u = new URL(raw);
    if (u.searchParams.has("channel_binding")) {
      u.searchParams.delete("channel_binding");
      return u.toString();
    }
    return raw;
  } catch {
    return raw;
  }
}

export function getDb(): Db | null {
  if (!process.env.DATABASE_URL) return null;
  if (!db) {
    client = postgres(pgConnectionUrl(process.env.DATABASE_URL), {
      max: 15,
      idle_timeout: 20,
      prepare: false, // required for Supabase transaction pooler
    });
    db = drizzle(client, {
      schema,
      logger:
        process.env.DB_TRACE === "1"
          ? {
              logQuery(query) {
                const t = (performance.now() % 100000).toFixed(0).padStart(6);
                console.log(`[db ${t}] ${query.replace(/\s+/g, " ").slice(0, 120)}`);
              },
            }
          : false,
    });
  }
  return db;
}

/** Run a query inside a transaction with the tenant context set (for RLS). */
export async function withTenant<T>(
  gymId: string,
  fn: (tx: Db) => Promise<T>
): Promise<T> {
  const database = getDb();
  if (!database) throw new Error("DB_NOT_CONFIGURED");

  const trace = process.env.DB_TRACE === "1";
  const started = performance.now();
  if (trace) console.log(`[tx ${(performance.now() % 100000).toFixed(0)}] START ${gymId.slice(0, 8)}`);
  return database.transaction(async (tx) => {
    // Queue the tenant context write without awaiting it separately.
    // postgres.js pipelines all queued statements on the connection in order,
    // so set_config travels in the same network round-trip as the caller's
    // first query/queries instead of costing an extra ~290ms round-trip.
    const tenantConfig = tx.execute(sql`select set_config('app.gym_id', ${gymId}, true)`);
    // Never leave an unhandled rejection; a failure aborts the transaction and
    // surfaces through the caller's own queries.
    Promise.resolve(tenantConfig).catch(() => {});
    try {
      return await fn(tx as unknown as Db);
    } finally {
      if (trace) {
        console.log(
          `[tx ${(performance.now() % 100000).toFixed(0)}] END   ${gymId.slice(0, 8)} ${Math.round(performance.now() - started)}ms`
        );
      }
    }
  });
}

export async function closeDb() {
  await client?.end({ timeout: 5 });
  client = null;
  db = null;
}

export { schema };

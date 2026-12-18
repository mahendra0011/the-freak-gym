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

/** The `unknown` pseudo-type: Postgres infers the real type from context. */
const UNKNOWN_OID = 705;

type SqlWithUnsafe = {
  unsafe(query: string, params?: unknown[], options?: Record<string, unknown>): unknown;
  typed(value: unknown, oid: number): unknown;
  __typedStringParams?: boolean;
};

/**
 * postgres.js asks the server for parameter/column types (an extra Describe
 * round-trip) whenever it cannot infer the types of a statement's JS
 * parameters. Strings are never inferable, and almost every parameter in this
 * app is a string (ids, dates, enums), so on a remote database every query
 * cost 2× RTT instead of 1×, and concurrently queued queries could not be
 * pipelined. Measured from India to us-east-2: 40 independent statements in
 * one transaction took ~20–29s; with the types known they take ~1.5–1.9s.
 *
 * Sending a string as the `unknown` oid (705) means exactly what an untyped
 * parameter already meant to Postgres (it infers the type from context, e.g.
 * uuid / date / enum columns), but lets the driver skip the Describe wait.
 * Semantics are unchanged; only the round-trips disappear.
 */
function pipelineParamTypes(target: SqlWithUnsafe | null | undefined): void {
  if (
    !target ||
    target.__typedStringParams ||
    typeof target.unsafe !== "function" ||
    typeof target.typed !== "function"
  ) {
    return;
  }
  const unsafe = target.unsafe.bind(target);
  const typed = target.typed.bind(target);
  target.unsafe = (query, params, options) =>
    unsafe(
      query,
      Array.isArray(params)
        ? params.map((p) => (typeof p === "string" ? typed(p, UNKNOWN_OID) : p))
        : params,
      options
    );
  target.__typedStringParams = true;
}

/** The postgres.js connection drizzle is using inside a transaction. */
function scopedClientOf(tx: unknown): SqlWithUnsafe | undefined {
  return (tx as { session?: { client?: SqlWithUnsafe } })?.session?.client;
}

export function getDb(): Db | null {
  if (!process.env.DATABASE_URL) return null;
  if (!db) {
    client = postgres(pgConnectionUrl(process.env.DATABASE_URL), {
      max: 15,
      idle_timeout: 20,
      // Drizzle sends each query as `unsafe(..., { prepare })`; prepared
      // statements stay ON unless a pooler cannot support them.
      prepare: process.env.DB_DISABLE_PREPARE === "1" ? false : undefined,
    });
    pipelineParamTypes(client as unknown as SqlWithUnsafe);
    db = drizzle(client, {
      schema,
      logger:
        process.env.DB_TRACE
          ? {
              logQuery(query) {
                const t = (performance.now() % 100000).toFixed(0).padStart(6);
                const text =
                  process.env.DB_TRACE === "2"
                    ? query.replace(/\s+/g, " ")
                    : query.replace(/\s+/g, " ").slice(0, 120);
                console.log(`[db ${t}] ${text}`);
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
    // Same parameter-typing fix as the root connection, for this transaction's
    // connection (each transaction gets a fresh scoped postgres.js client).
    pipelineParamTypes(scopedClientOf(tx));

    // Queue the tenant context write without awaiting it separately.
    // postgres.js pipelines all queued statements on the connection in order,
    // so set_config travels in the same network round-trip as the caller's
    // first query/queries instead of costing an extra round-trip.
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

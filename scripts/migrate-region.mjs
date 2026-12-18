/**
 * Copy the whole FREAK OS database (schema + RLS + data + sequences) from the
 * current Neon project to a NEW Neon project in a closer region (e.g. Mumbai
 * `aws-ap-south-1` / Singapore `aws-ap-southeast-1`).
 *
 * Why: the app is used from Jabalpur (India) while the DB lives in us-east-2.
 * Every SQL round-trip costs ~290ms. A Mumbai/Singapore project brings that
 * down to ~30-50ms — the single biggest performance win available.
 *
 * Usage (safe by default: dry-run unless --yes is passed):
 *   1. Create a new Neon project in the Mumbai (aws-ap-south-1) region.
 *   2. Copy its pooled connection string.
 *   3. Run:
 *        $env:TARGET_DATABASE_URL="postgresql://...neon.tech/neondb?sslmode=require"
 *        node scripts/migrate-region.mjs --yes
 *      (or put TARGET_DATABASE_URL in .env.local / .env)
 *   4. If the row counts match, replace DATABASE_URL with TARGET_DATABASE_URL
 *      in .env.local, .env.prod and your host (Render) env vars, restart the
 *      server, and verify. Keep the old project for a few days as a backup.
 *
 * The target database is WIPED (public schema tables truncated) before copy,
 * so never point TARGET_DATABASE_URL at the live/source database.
 */
import { readFileSync } from "node:fs";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { loadEnv } from "./env.mjs";

loadEnv();

const SOURCE_URL = process.env.DATABASE_URL;
const TARGET_URL = process.env.TARGET_DATABASE_URL;
const APPLY = process.argv.includes("--yes");

function pgUrl(raw) {
  try {
    const u = new URL(raw);
    u.searchParams.delete("channel_binding");
    return u.toString();
  } catch {
    return raw;
  }
}

function hostOf(raw) {
  try {
    return new URL(raw).host;
  } catch {
    return "?";
  }
}

if (!SOURCE_URL || !TARGET_URL) {
  console.error("DATABASE_URL (source) and TARGET_DATABASE_URL (new region) are required.");
  process.exit(1);
}
if (hostOf(SOURCE_URL) === hostOf(TARGET_URL)) {
  console.error("Source and target hosts are identical — refusing to run.");
  process.exit(1);
}

const source = postgres(pgUrl(SOURCE_URL), { max: 4, prepare: false, connect_timeout: 30, idle_timeout: 20 });
const target = postgres(pgUrl(TARGET_URL), { max: 4, prepare: false, connect_timeout: 30, idle_timeout: 20 });

const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);

const ident = (name) => `"${String(name).replace(/"/g, '""')}"`;

async function publicTables(sql) {
  const rows = await sql`
    select table_name from information_schema.tables
    where table_schema = 'public' and table_type = 'BASE TABLE'
    order by table_name`;
  return rows.map((r) => r.table_name);
}

/** Order tables so referenced (parent) tables are copied before children. */
async function topoOrder(sql, tables) {
  const fks = await sql`
    select tc.table_name as child, ccu.table_name as parent
    from information_schema.table_constraints tc
    join information_schema.constraint_column_usage ccu
      on ccu.constraint_name = tc.constraint_name and ccu.table_schema = tc.table_schema
    where tc.constraint_type = 'FOREIGN KEY' and tc.table_schema = 'public'`;
  const deps = new Map(tables.map((t) => [t, new Set()]));
  for (const fk of fks) {
    if (fk.child !== fk.parent && deps.has(fk.child) && deps.has(fk.parent)) {
      deps.get(fk.child).add(fk.parent);
    }
  }
  const out = [];
  const state = new Map(); // 1 visiting, 2 done
  const visit = (t) => {
    if (state.get(t) === 2) return;
    if (state.get(t) === 1) return; // cycle: break arbitrarily
    state.set(t, 1);
    for (const d of deps.get(t) ?? []) visit(d);
    state.set(t, 2);
    out.push(t);
  };
  tables.forEach(visit);
  return out;
}

try {
  log(`Source: ${hostOf(SOURCE_URL)}`);
  log(`Target: ${hostOf(TARGET_URL)} (${APPLY ? "LIVE RUN" : "DRY RUN — pass --yes to apply"})`);

  const [{ ok }] = await target`select 1 as ok`;
  if (!ok) throw new Error("Target not reachable");
  log("Target connection OK");

  if (!APPLY) {
    const srcTables = await publicTables(source);
    const ordered = await topoOrder(source, srcTables);
    let total = 0;
    for (const t of ordered) {
      const [{ c }] = await source.unsafe(`select count(*)::int as c from public.${ident(t)}`);
      total += c;
    }
    log(`Would copy ${ordered.length} tables / ${total} rows. Re-run with --yes to apply.`);
    process.exit(0);
  }

  // 1. Schema — drizzle migrations
  log("Applying schema migrations on target…");
  await migrate(drizzle(target), { migrationsFolder: "./lib/db/migrations" });

  // 2. RLS policies + helper function
  log("Applying RLS policies on target…");
  const rlsSql = readFileSync(new URL("../lib/db/rls.sql", import.meta.url), "utf8");
  await target.unsafe(rlsSql);

  // 3. Truncate target tables (fresh project) and copy data parent-first
  const srcTables = await publicTables(source);
  const tgtTableSet = new Set(await publicTables(target));
  const ordered = (await topoOrder(source, srcTables)).filter((t) => tgtTableSet.has(t));
  const missing = srcTables.filter((t) => !tgtTableSet.has(t));
  if (missing.length) log(`WARN target missing tables (skipped): ${missing.join(", ")}`);

  log("Truncating target public tables…");
  await target.unsafe(
    `truncate table ${ordered.map((t) => `public.${ident(t)}`).join(", ")} restart identity cascade`
  );

  const BATCH = 400;
  const counts = {};
  for (const table of ordered) {
    const rows = await source.unsafe(`select * from public.${ident(table)}`);
    counts[table] = rows.length;
    if (rows.length === 0) continue;
    const cols = Object.keys(rows[0]);
    const colList = cols.map(ident).join(", ");
    for (let i = 0; i < rows.length; i += BATCH) {
      const chunk = rows.slice(i, i + BATCH).map((r) => cols.map((c) => r[c]));
      // Raw parameterised multi-row insert; jsonb/arrays are sent as text via
      // postgres.js' type inference on the target column types.
      const placeholders = chunk
        .map(
          (_, ri) =>
            `(${cols.map((_, ci) => `$${ri * cols.length + ci + 1}`).join(", ")})`
        )
        .join(", ");
      const params = chunk.flat();
      await target.unsafe(
        `insert into public.${ident(table)} (${colList}) values ${placeholders} on conflict do nothing`,
        params
      );
    }
    log(`  copied ${table}: ${rows.length} rows`);
  }

  // 4. Reset sequences so new inserts don't collide with copied ids
  log("Resetting sequences…");
  const seqs = await target`
    select c.relname as seq, t.relname as tbl, a.attname as col
    from pg_class c
    join pg_depend d on d.objid = c.oid and d.deptype in ('a','i')
    join pg_class t on t.oid = d.refobjid
    join pg_attribute a on a.attrelid = t.oid and a.attnum = d.refobjsubid
    join pg_namespace n on n.oid = c.relnamespace
    where c.relkind = 'S' and n.nspname = 'public'`;
  for (const s of seqs) {
    await target.unsafe(
      `select setval(public.${ident(s.seq)}, coalesce((select max(${ident(s.col)}) from public.${ident(s.tbl)}), 0) + 1, false)`
    );
  }

  // 5. Verify row counts
  log("Verifying row counts…");
  let mismatches = 0;
  for (const table of ordered) {
    const [{ c }] = await target.unsafe(`select count(*)::int as c from public.${ident(table)}`);
    if (c !== counts[table]) {
      mismatches++;
      log(`  MISMATCH ${table}: source=${counts[table]} target=${c}`);
    }
  }
  log(mismatches === 0 ? "✓ All row counts match. Migration complete." : `✗ ${mismatches} table(s) mismatch — investigate before switching.`);
  log(`Tables: ${ordered.length}, rows: ${Object.values(counts).reduce((a, b) => a + b, 0)}`);
  log("Next: set DATABASE_URL=TARGET_DATABASE_URL in .env.local, .env.prod and Render env, restart, verify login/dashboard. Keep the old project as backup.");
  process.exit(mismatches === 0 ? 0 : 2);
} catch (err) {
  console.error("Migration failed:", err);
  process.exit(1);
} finally {
  await source.end({ timeout: 5 }).catch(() => {});
  await target.end({ timeout: 5 }).catch(() => {});
}

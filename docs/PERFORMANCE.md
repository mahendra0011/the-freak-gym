# Performance notes

Measured on the real deployment (Windows client in Jabalpur, India; Neon Postgres in
`us-east-2`). Every number here comes from an actual test, not an estimate.

## The physics: latency to the database

| Measurement | Value |
| --- | --- |
| One round-trip (`select 1`) | ~290 ms |
| One `withTenant` transaction (BEGIN + set_config + query + COMMIT) | ~1.2 s |
| Prepared statement, second execution | ~300 ms |
| 40 independent statements in one transaction (pipelined) | ~1.5 s |
| Same 40 statements, not pipelined | ~20–29 s |

Because the database is in Ohio and the users are in India, **the number of network
round-trips per page is the single biggest performance factor** in this codebase.

## What was fixed

- **Parameter typing / pipelining** (`lib/db/client.ts`): postgres.js sends every
  string parameter without a type, which forces an extra Describe round-trip per
  statement and stops concurrent statements from being pipelined. String parameters
  are now sent as the `unknown` oid (705) – the same thing Postgres already inferred
  from context – so the Describe wait disappears. 40 statements in one transaction:
  ~20–29 s → ~1.5 s.
- **`withTenant` pipelining** (`lib/db/client.ts`): the `set_config` tenant context is
  queued instead of awaited, so it travels with the caller's first query.
- **`getReports`** (`lib/os/reports.ts`): 10 parallel transactions → 1 transaction;
  independent read groups are pipelined; the sales/dues cards no longer run 5
  correlated subqueries per row (set-based lookups joined in memory).
- **`getStoreDashboard`** (`lib/os/store/reports.ts`): ~14 sequential round-trips →
  one pipelined wave.
- **`getCoaching`** (`lib/os/coaching.ts`): 13 sequential queries → one pipelined wave.
- **`getMemberHome`** (`lib/os/memberView.ts`) and the member dashboard page: all
  independent reads run in parallel.
- **Root layout** (`app/layout.tsx`, `lib/os/settings.ts`, `lib/os/public-plans.ts`):
  the website-sections and public-plans DB reads are cached (`unstable_cache`, 5 min,
  tag-invalidated on save) instead of running on every request.
- **Scrolling/animations**: Lenis + GSAP and the blurred ambient-glow orbs now run only
  on the marketing site, not on `/owner`, `/member`, `/auth`, `/join`; the duplicate
  Lenis instance in `OwnerShell` is gone.
- **Welcome splash** (`components/os/WelcomeSplash.tsx`): once per device, 12 s hard
  timeout, dismissed on video error.
- **Auto refresh** (`components/os/AutoRefresh.tsx` callers): 30 s → 120 s (member),
  120 s → 300 s (owner).

## Remaining recommendations

1. **Move the Neon project to a region closer to India** (Mumbai `aws-ap-south-1` or
   Singapore `aws-ap-southeast-1`). 290 ms → ~30–50 ms round-trip makes everything
   ~6–10× faster. Use `scripts/migrate-region.mjs` to copy schema + RLS + data:
   ```powershell
   $env:TARGET_DATABASE_URL="postgresql://...mumbai...neon.tech/neondb?sslmode=require"
   node scripts/migrate-region.mjs          # dry run: shows tables/rows
   node scripts/migrate-region.mjs --yes    # copy + verify row counts
   ```
   Then point `DATABASE_URL` (`.env.local`, `.env.prod`, Render) at the new project.
2. Each `withTenant` call still costs BEGIN + COMMIT (~2 round-trips). Pages that run
   many tenant functions would benefit from sharing one transaction per request.
3. Test performance with a production build (`npm run build` then
   `node .next/standalone/server.js`), not `next dev` – Turbopack compiles on demand.

## How to measure again

- `DB_TRACE=1` logs every SQL statement and transaction duration to the server console.
- `DB_TRACE=2` logs full SQL text.
- Production build on a custom port: `npx next start -p 3005`.

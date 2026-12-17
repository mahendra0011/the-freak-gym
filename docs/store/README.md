# Store Module — Design Pack (next steps after the detailed plan)

Plan ke §12 "Aage kya banana hai?" ke chaar items yahan deliverables ke roop mein hain, aur sab **existing `the-freak-gym` codebase** (Drizzle schema, `withTenant` + RLS, `lib/auth/permissions.ts`, `OWNER_NAV`, store placeholder page) ke hisaab se grounded hain.

| File | Kya hai |
|---|---|
| [`01-store-module.sql`](./01-store-module.sql) | Detailed SQL schema — migration `0013_store_module.sql`: existing tables (`products, sales, sale_items, suppliers, purchases, expenses, staff`) ko ALTER karta hai, 29 naye tables banata hai, purane data ka backfill, atomic invoice-number function, RLS block |
| [`02-mockups.html`](./02-mockups.html) | Visual UI mockup (browser mein kholo) — tabs: **POS Billing**, **Payment Modal** (split / UPI QR / Udhaar / Manager PIN), **Add Product** |
| [`02-pos-and-product-ui-spec.md`](./02-pos-and-product-ui-spec.md) | POS screen ki full spec (layout, shortcuts, validations, payment modes, offline) + Add Product form ka field-by-field design |
| [`03-api-endpoints.md`](./03-api-endpoints.md) | ~120 API endpoints (`/api/v1/store/*`) — permission, phase, notes; checkout/purchase ka request example aur transaction order; existing endpoints jo change honge |
| [`04-plan-gaps-and-additions.md`](./04-plan-gaps-and-additions.md) | **Plan review** — codebase conflicts, plan mein kya missing tha (30 items), business rules, permissions mapping, open decisions, build order, extra tests |

---

## Sabse pehle dhyan dene wali baatein (top findings)

1. **Plan ke 7 tables pehle se codebase mein hain** (`products, sales, sale_items, suppliers, purchases, expenses, audit_logs`) — naye table nahi, **ALTER + backfill** chahiye. Purani `purchases` flat hai (per-product row) → `purchases_legacy` + naya header/items model.
2. **Har table mein `gym_id` + RLS zaroori hai** (plan ke kisi table mein nahi tha). Soft delete `is_deleted` nahi, existing convention `deleted_at`.
3. **Plan mein 3 badi cheezein gayab thin:** customers master (walk-in + member link + credit limit), supplier payment allocation (ek payment → kai invoices) aur supplier/purchase returns. Saath hi: `sale_item_batches` (FEFO ek line ko 2+ batches mein tod sakta hai), stock adjustment approval document, physical count tables, atomic FY-wise invoice sequence.
4. **Line-level tax breakup + snapshots** (taxable, CGST/SGST/IGST, HSN, cost, commission, product name) ke bina GSTR-1 style report aur "sale ke waqt ka cost" profit sahi nahi banega.
5. **Udhaar payment mode nahi hai** — `paid=0, due=total`. Existing `payment_mode` enum mein credit add mat karo; store ke liye `store_payment_mode` (nav `store_credit`).
6. **`credit_wallet` (WhatsApp/SMS credits) ko customer credit note samajhne ki galti na ho** — credit notes ke liye alag `store_credit_notes`.
7. **RBAC:** aaj sirf `inventory.manage` hai; plan ke 14 toggles ke liye naye `store.*` permission keys chahiye. Existing `receptionist` preset mein `inventory.manage` hai isliye reception abhi Store Dashboard khol leta hai. `overrides?.length` fallback bug ki wajah se staff ki saari permissions hatana possible nahi. **Cost hiding server-side karo** (API response se fields strip), sirf UI hide kaafi nahi.
8. **Qty `numeric(12,3)` karo** — `kg`/`g` units ke saath existing `integer` stock/qty se loose sale (500 g) possible nahi.
9. **`purchases`/`products` legacy data:** agar production data nahi hai to migration ke baad `purchases_legacy` drop kar sakte ho (SQL ke rollback notes dekho).
10. **Owner se 10 decisions confirm karne hain** — `04-plan-gaps-and-additions.md` §7 (GST on membership, membership due vs store credit limit, store cash in cash book, fractional qty, etc.).

## Kaise use karein

- Mockup dekhne ke liye: `docs/store/02-mockups.html` ko browser mein kholo.
- SQL apply karne se pehle: branch/test DB par chalao; phir `lib/db/schema.ts` update karke `npm run db:generate` se Drizzle migration + journal sync karo, `lib/db/rls.sql` mein SQL §23 ka block add karo, `npm run db:setup` chalao.
- API doc ko implementation ke waqt checklist ki tarah use karo — har endpoint ke saamne permission aur phase likha hai.
- Build order: `04-plan-gaps-and-additions.md` §8 (Step 0 → Phase 1 → 2 → 3 → 4).

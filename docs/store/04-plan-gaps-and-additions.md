# Plan Review — Kya Missing / Conflicting Tha, Aur Kya Add Kiya Gaya

> Source plan: "Gym Store Management System: Detailed Plan" (12 sections).
> Reviewed against the real codebase `the-freak-gym`: `lib/db/schema.ts`, `lib/db/migrations/*`, `lib/auth/permissions.ts`, `lib/os/nav.ts`, `lib/os/inventory.ts`, `app/(os)/owner/store/[[...slug]]/page.tsx`, `lib/os/settings.ts`.
> Every item below either has a fix in `01-store-module.sql` (schema) / `03-api-endpoints.md` (API) or is flagged as an **open decision**.

---

## 1. Plan vs existing codebase — conflicts jo pehle solve karna zaroori hai

| # | Plan kehta hai | Codebase mein reality | Kya kiya / karna hai |
|---|---|---|---|
| C1 | Tables `products, sales, sale_items, suppliers, purchases, expenses, audit_logs` "banane" hain | Ye **already exist karte hain** (0001/0002) — chhote columns ke saath. `purchases` flat hai (per-product row), `sales` mein `invoice_no` / `due` / `discount` / `tax` nahi, `sale_items` mein `qty` integer hai aur product delete par **CASCADE** | Naye table nahi, **ALTER + data backfill** (`01` §2–§15). Purani flat `purchases` → `purchases_legacy` (verify ke baad drop). `sale_items.product_id` FK → `RESTRICT` |
| C2 | Har table ke columns plan mein listed hain | Har business table mein **`gym_id` zaroori** hai (RLS `app_gym_id()`), warna tenant isolation tootegi. Plan ke kisi table mein `gym_id` nahi tha | Sabhi naye tables mein `gym_id` + RLS policy (SQL §23) |
| C3 | Soft delete = `is_deleted` flag | Existing convention `deleted_at timestamptz` (members me aisa hi hai) | `deleted_at` use kiya |
| C4 | `audit_logs`: `user_id, old_value, new_value, created_at` | Actual columns: `actor_id, action, entity, entity_id, before_json, after_json, ip, at` | Existing table as-is reuse |
| C5 | Money fields "decimal" | Existing `numeric(10,2)`; qty existing `integer` | Money `numeric(12,2)` (avg cost `12,4`); qty `numeric(12,3)` — warna `kg`/`g` units se loose sale possible nahi (existing `stock`/`qty` integer the) |
| C6 | Payment modes: Cash/UPI/Card/**Udhaar**/Split | Existing enum `payment_mode` mein udhaar/credit nahi | **Udhaar koi payment mode nahi hai** — `paid=0, due=total, status='due'`. Naya `store_payment_mode` sirf `store_credit` (credit note) add karta hai. Supplier payments existing `payment_mode` use karte hain |
| C7 | `credit_notes` table plan mein already listed | Existing `credit_notes` membership refunds ke liye hai (gym_id/customer/balance nahi); existing **`credit_wallet` = WhatsApp/SMS credits** hai (customer credit nahi!) | Naya `store_credit_notes` (balance generated column, expiry, redemption link). `credit_wallet` ko customer credit samajhna galti hogi |
| C8 | Settings screen mein store settings | Existing settings `gyms` + `gyms.branding_json` mein hain (`lib/os/settings.ts`), koi settings table nahi | Naya `store_settings(gym_id, key, value jsonb)` — keys list SQL §20 mein; business info `gyms` se sync |
| C9 | `sales.member_id` + `staff_id` | Existing `sales.created_by` (users.id) hai; member optional | `created_by` hi staff hai (commission ke liye `staff.user_id` se join). Customer ke liye naya `customer_id` (nullable) |
| C10 | Plan mein combined bill "ek invoice" | Existing `invoices.member_id NOT NULL` + `items_json` (koi line table nahi) | `sales.invoice_id → invoices.id` link. Combined print = membership invoice JSON + store items merge. **Payments alag rehte hain** (`payments` membership ke liye, `sale_payments` store ke liye) taaki cash book/reports mein double count na ho — POS combined bill par payment ko dono mein split karke record karta hai |
| C11 | Reception = "receptionist" role | Existing presets: `manager, trainer, receptionist, accountant`; **receptionist preset mein `inventory.manage` already hai** aur store placeholder page `requirePermission("inventory.manage")` se guarded hai → reception aaj Store Dashboard khol sakta hai (plan kehta hai ❌) | Store ko naye `store.*` permissions se gate karo; placeholder page ka guard hatao. §4 neeche |

---

## 2. Missing in plan's data model (SQL mein add kiya)

| # | Kya missing tha | Kyun zaroori | Kahan add hua |
|---|---|---|---|
| D1 | **Customers master** — plan mein "Customers" page hai par table nahi. Sirf `sales.customer_name/phone` se profile, history, credit limit, dues nahi ban sakte | Walk-in + member dono ek jagah; ek phone = ek customer | `store_customers` (member_id unique link, `credit_limit`, `credit_days`) |
| D2 | **Credit limit + credit days** kisi table mein nahi tha ("udhaar sirf credit limit tak") | Udhaar validation + due date/aging | `store_customers.credit_limit`, `credit_days`; `sales.due_date` |
| D3 | **Customer due collection** ka model nahi — `sale_payments` sirf sale ke saath | Pending Payments → "Collect payment (partial/full)", ek payment se multiple invoices | Har collection = `sale_payments` row (per invoice) + `sales.paid/due/status` update; lump-sum oldest-first allocate |
| D4 | **Supplier payment → multiple invoices** — plan ke `supplier_payments` mein ek `purchase_id` | Advance + allocation dono | `supplier_payments.unallocated_amount` + `supplier_payment_allocations` |
| D5 | **Supplier/Purchase Return** — Sales section mein likha hai, koi table nahi | Expired/damaged maal supplier ko wapas, payable adjust | `purchase_returns`, `purchase_return_items` (+ `stock_movements.purchase_return`) |
| D6 | **Purchase order items** table nahi | PO → multiple products | `purchase_order_items` (+ `received_qty`, partial receiving) |
| D7 | **Stock adjustment document/approval** — sirf `stock_movements` tha | Ek adjustment mein multiple items, owner approval, kisne kiya, status | `stock_adjustments` + `stock_adjustment_items`; movement tabhi jab approve ho |
| D8 | **Physical stock count** tables nahi the (Phase 3 feature) | Count session → difference → auto adjustment | `stock_counts`, `stock_count_items` (difference generated column) |
| D9 | **Invoice numbering race** — "unique aur sequential" par koi counter nahi | FY-wise reset, do counters par ek saath sale | `store_document_sequences` + atomic `store_next_doc_no()` (PG function, `ON CONFLICT … UPDATE … RETURNING`) |
| D10 | **FEFO split**: ek cart line 2+ batches se poori ho sakti hai, `sale_items.batch_id` single column tha | Sahi COGS, batch-wise return/restock, expiry report | `sale_item_batches` (sale item ↔ batch ↔ qty ↔ unit_cost) |
| D11 | **Tax breakup**: sirf ek `tax` column tha. GST report (GSTR-1), CGST+SGST vs IGST, HSN summary possible nahi | GSTR-1 style report, inclusive/exclusive | Har line par `taxable_value, cgst, sgst, igst, hsn_code, gst_percent, tax_inclusive`; bill par total + `round_off`; supplier `state_code` + store `state_code` se IGST decide |
| D12 | **Sale snapshot fields** — product name, SKU, MRP, GST%, cost price, commission sale ke waqt capture nahi hote the | Reprint purana price dikhaye; profit/commission baad ke product edits se na badle | `sale_items.product_name, sku, hsn_code, mrp, cost_price, commission_percent, commission_amount` |
| D13 | **Cancel metadata** — sirf `status` tha | "cancel (reason ke saath, permission)" + audit | `sales.cancelled_at/by/cancel_reason`, `sale_items.returned_qty`, `purchases.cancelled_*` |
| D14 | **Return restock**: `restock bool` se partial restock (2 resellable + 1 damaged) possible nahi; batch-aware restock nahi | "Stock wapas add (sirf resellable ho to)" | `sale_return_items.restock_qty` + `damaged_qty` + `batch_id`; CHECK `restock_qty + damaged_qty = qty` |
| D15 | **Credit note lifecycle** — balance, expiry, redemption, partial use nahi | Refund mode "credit note", POS mein redeem | `store_credit_notes` (generated `balance`, `expires_at`), `sale_payments.credit_note_id` |
| D16 | **Plan ke saath free product** — product par toggle tha, par **plan ↔ product mapping** nahi | "12 mahine plan par free shaker" auto add | `plan_free_products` (plan_id, product_id, variant_id, qty); sale line `is_free`, `free_reason` |
| D17 | **Loyalty ledger** (Phase 3) | Points earn/redeem audit | `store_loyalty_ledger` (balance = SUM) |
| D18 | `held_bills` mein `gym_id`, label, customer link nahi tha | Multi-tenant + "Resume" screen par pehchaan | Fields added |
| D19 | **Offline POS idempotency** — koi key nahi | Sync par duplicate invoice na bane | `sales.client_uuid` + unique partial index; `POST /sync/push` per-sale result |
| D20 | **SKU / barcode uniqueness** rule nahi tha | Duplicate barcode scan → galat product | Per-gym unique partial indexes (products + variants, case-insensitive SKU) |
| D21 | **Purchase free qty / landed cost** — supplier scheme (10+1) aur transport charge allocation nahi | Sahi unit cost, profit | `purchase_items.free_qty`; landed cost = (taxable + allocated other charges) / (qty + free_qty) → batch `cost_price` |
| D22 | **Cost method** — "last price / average price" option, par dono store karne ki jagah nahi thi | Purchase ke baad cost update | `products.cost_price` (last) + `products.avg_cost` (weighted avg) + setting `inventory.cost_method`; profit **batch cost (actual)** se |
| D23 | **Manager PIN** — "manager PIN / approval" par staff ke paas PIN store hi nahi tha (sirf members ke paas `pin_hash` hai) | Discount limit, cancel, bade adjustment approval | `staff.approval_pin_hash`, failed attempts, locked_until |
| D24 | **Per-staff discount limit** column nahi tha | "Max discount %" role-wise + owner override | `staff.store_discount_limit` (manager 20, receptionist 5, baaki 0; owner = 100) |
| D25 | **Expense scope** — store expenses gym expenses mein mix ho jaate | Store P&L vs Gym P&L alag | `expenses.scope ('gym'|'store'|'general')` + `deleted_at` |
| D26 | **Branch column** store documents par nahi | Multi-branch transfer/purchase/report future mein painful migration | `branch_id` nullable: `sales, purchases, purchase_orders, stock_*` |
| D27 | Existing `products.stock`/`sales.mode` purane columns | Naye model se drift | `sales.mode` backfill ke baad drop; `products.stock` = maintained cache, reconciliation report (API 3.12) |
| D28 | Product delete par sales history ud jaati (CASCADE) | Audit/legal | FK `RESTRICT`, soft delete only |
| D29 | Unit enum mein `pcs, kg, g, …` par stock integer | Loose sale (500g) impossible | qty numeric(12,3) sab jagah |
| D30 | Credit note / member balance "adjust" refund mode | POS tender ke liye mode chahiye | `store_payment_mode` mein `store_credit` |

---

## 3. Missing business rules / flows (plan mein likha tha, detail nahi)

1. **Effective discount limit = `min(product.max_discount ?? 100, staff.store_discount_limit)`**; owner 100. Price override = discount treat hoga. Approval trail: `sales.discount_approved_by`, `discount_reason` + audit log.
2. **Udhaar credit check**: `outstanding store due (status due/partial) + new due ≤ credit_limit`. Walk-in ke liye udhaar allowed nahi (member-linked customer hi). Credit note redeem se due kam hota hai. Membership due ko store credit limit mein count karna ya nahi — **open decision O3**.
3. **FEFO + expired block**: lot sellable iff `expiry_date IS NULL OR expiry_date >= today (IST)`. Non-expiry/non-batch products ke liye bhi ek default lot (batch_no NULL) banta hai taaki allocation uniform rahe. `stock_batches.qty_available` kabhi negative nahi; `allow_negative_stock` sirf `products.stock` ko negative jaane deta hai (batch link NULL, movement phir bhi banta hai).
4. **Concurrency**: checkout/adjustment/purchase/return sab ek transaction mein; product rows `SELECT … FOR UPDATE` (ordered by id) + batch rows lock; conditional stock update. Aadha stock kabhi commit nahi hoga.
5. **Cancel invoice**: returns ho chuke ho to block; warna har lot wapas (`qty − returned_qty`), movement `sale_return` (reason cancel), payment reverse: cash/UPI → refund record, udhaar → due khatam, store credit → note balance restore. Linked combined invoice ho to sirf store portion cancel hota hai.
6. **Return refund calculation**: per unit refund = original line ki net taxable (after pro-rata discount) + original tax snapshot; unpaid portion pehle `restore_due` se adjust, bacha hua `refund_amount` ya credit note.
7. **GST inclusive/exclusive**: inclusive → `taxable = gross × 100 / (100 + gst)`; exclusive → `tax = taxable × gst/100`. Line-level round 2 dp; bill-level round-off to nearest rupee (`settings.invoice.round_off`). Composition/non-GST (`tax.enabled=false`) → GST 0 + invoice par composition note.
8. **Purchase cost update**: `cost_price = last landed cost` (ya setting ke hisaab se avg), `avg_cost = (purani stock×avg + nayi qty×landed)/(stock+nayi qty)`; free qty bhi cost carry karti hai. Profit hamesha `sale_item_batches.unit_cost` (actual) se — average se nahi.
9. **Trainer commission**: sale ke waqt `commission_percent = product.trainer_commission` snapshot; `commission_amount = taxable_value × % / 100` (discount ke baad). Commission report + salary integration (`GET /reports/commissions`). Free item par commission nahi.
10. **Free-with-plan**: plan select hone par POS `plan_free_products` se ₹0 line add kare (`is_free`), stock FEFO se nikle, cost "promo expense" ki tarah P&L mein dikhe.
11. **Cash book integration**: aaj `cash_book` per-gym daily opening/closing hai. Store ke cash sales/expenses/refunds isme dikhne chahiye — ya alag store counter. **Open decision O4**.
12. **Return without invoice**: plan mein nahi hai; MVP mein original invoice se hi return (recommended), manual adjustment se inventory correct karo.
13. **Print/share**: thermal 58mm/80mm + A4; combined bill = membership invoice + store invoice ek document. WhatsApp/SMS existing message templates/logs se. PDF existing `@react-pdf/renderer` pattern (`lib/os/pdf.tsx`).
14. **Settings defaults**: pehli baar read par defaults; owner save kare tabhi `store_settings` mein row bane. Tax/GST off toggle invoice template + reports dono mein respect ho.
15. **Approval threshold for adjustments**: `inventory.large_adjustment_qty` se zyada ya `lost`/`damaged` bade qty → `pending`; approve hone tak stock unchanged. Self-approval allow nahi (owner except).

---

## 4. Roles & permissions — plan ke 14 toggles ko actual RBAC mein kaise daalein

Aaj `lib/auth/permissions.ts` mein sirf 16 permissions hain aur inventory ke liye ek hi `inventory.manage` (jo equipment/lockers/old POS sab gate karta hai). Plan ke mutabik chahiye:

**Naye permission keys (suggested):**

| Plan ka toggle | Permission key | Owner | Manager | Receptionist | Trainer |
|---|---|:-:|:-:|:-:|:-:|
| Store dashboard dekhna | `store.dashboard` | ✅ | ✅ | ❌ | ❌ |
| POS use karna | `store.pos` | ✅ | ✅ | ✅ | optional (default ❌) |
| Products add / edit | `store.products` | ✅ | ✅ | ❌ | ❌ |
| **Purchase price dekhna** | `store.cost.view` | ✅ | ✅ | ❌ | ❌ |
| Discount dena | `store.discount` + `staff.store_discount_limit` | 100 | 20 | 5 | 0 |
| Stock adjust karna | `store.stock.adjust` | ✅ | ✅ | ❌ | ❌ |
| Physical stock count | `store.stock.count` | ✅ | ✅ | ❌ | ❌ |
| Purchase entry / PO | `store.purchase` | ✅ | ✅ | ❌ | ❌ |
| Invoice cancel / refund | `store.sales.cancel` + `store.sales.refund` | ✅ | ✅ | ❌ | ❌ |
| Due payment collect | `store.dues.collect` | ✅ | ✅ | ✅ | ❌ |
| Suppliers | `store.suppliers` | ✅ | ✅ | ❌ | ❌ |
| Store customers | `store.customers` | ✅ | ✅ | optional (POS picker ke liye `store.pos` kaafi) | ❌ |
| Store expenses | `store.expenses` | ✅ | ✅ | ❌ | ❌ |
| Store reports dekhna | `store.reports` | ✅ | ✅ | ❌ | ❌ |
| Profit dekhna (P&L, cost/margin columns) | `store.profit.view` | ✅ | ❌ | ❌ | ❌ |
| Data export | `store.export` | ✅ | ✅ | ❌ | ❌ |
| Store settings | `store.settings` | ✅ | ❌ | ❌ | ❌ |

**Jo bugs/constraints existing RBAC mein hain (fix karna zaroori):**
1. `permissionsForStaff`: `overrides?.length ? overrides : PRESET_PERMISSIONS[preset]` — **khaali array bhi preset par fall back karta hai**, matlab owner kisi staff ki saari permissions hatana chahe to nahi ho sakta. Fix: `overrides != null ? overrides : preset` (aur staff create karte waqt `null` vs `[]` ka farq handle karo; purane rows `null` hain).
2. `applyAccessLevel` sirf members/billing perms block karta hai — `add_only` / `edit_only` / `no_delete` levels store permissions ko nahi chhoote. `store.sales.cancel`, `store.sales.refund`, `store.products` delete ke liye bhi block rules add karo.
3. `store_discount_limit` store permissions se separate field hai (owner override kar sakta hai), permissions JSON ke andar na daalein.
4. **Cost hiding sirf UI mein nahi** — serializers/API responses se `costPrice/avgCost/margin/commission` strip karo jab `store.cost.view` na ho; exports mein bhi columns hatao. Warna receptionist DevTools se dekh lega.
5. Receptionist preset mein `inventory.manage` hai — store placeholder page isliye reception ko dikh raha hai. Naye store pages `store.*` se guard honge; `inventory.manage` ko equipment/lockers tak seemit rakho.
6. Manager ko `store.settings` nahi (preset), par `store.cost.view` + `store.discount` (20%) milega; `store.profit.view` sirf owner.
7. Trainer POS optional: default preset mein `store.pos` na do; owner chahe to manually ON kare. Trainer ke paas `store.cost.view` / `store.discount` / `store.sales.cancel` kabhi nahi.
8. Approval PIN owner settings se set/reset hoga (`staff.approval_pin_hash`, scrypt — members ke `pin_hash` jaisa pattern reuse karo).

---

## 5. API / report coverage — plan mein jo tha vs jo add hua

`03-api-endpoints.md` mein **~120 endpoints** hain. Plan ke features jo pehle API list mein nahi the (ya adhoore the) aur ab add hue:

- **Held bills** (4.12) — plan mein feature tha, API nahi.
- **Stock adjustments + approval workflow** (3.4–3.7), **physical counts** (3.8–3.10).
- **Purchase orders** poora CRUD + send/cancel/PDF/share + partial receive (5.1–5.7).
- **Supplier returns** (5.12–5.13) aur **supplier payment allocation / advance** (6.7–6.9).
- **Progress payments / customer ledger / credit notes** (4.5, 4.13–4.15, 7.7, 9.17).
- **Approval / manager PIN** verification (4.16) + `approval` field har sensitive endpoint par.
- **Offline sync** pull/push with idempotency (11.1–11.2).
- **Combined bill linking**, invoice share (4.11), invoice PDF/thermal/A4 (4.10).
- **Per-report endpoints** (15 reports) + generic export (9.19) + **reorder suggestions** (9.20) + **reconciliation** (3.12).
- **Settings CRUD** + UPI QR/logo upload + test print (10.x).
- **Barcode fast lookup** (2.10) aur **bulk lookup** (2.14).
- **Member app catalog/purchases** (12.x, future).
- **Product import/export/bulk** endpoints (2.7–2.9) + duplicate (2.6).
- **Existing endpoints jo change honge** unki list (03 §13) — staff toggles, permissions, nav, old inventory form replacement.

---

## 6. Sidebar / routes mapping (existing `OWNER_NAV` ke saath)

Plan ka sidebar tree → Next.js routes (sab `/owner/store/*` ke andar; `store/[[...slug]]` placeholder ko replace karega):

```
STORE (naya nav group — lib/os/nav.ts mein OWNER_NAV ke "Money" ke baad)
├── Dashboard                 /owner/store                      store.dashboard
├── POS (Billing)             /owner/store/pos                  store.pos
├── Products
│   ├── All Products          /owner/store/products              store.products
│   ├── Add Product           /owner/store/products/new          store.products
│   └── Categories & Brands   /owner/store/catalog               store.products
├── Inventory
│   ├── Current Stock         /owner/store/inventory             store.products
│   ├── Batches & Expiry      /owner/store/inventory/batches     store.products
│   ├── Stock Adjustment      /owner/store/inventory/adjustments store.stock.adjust
│   ├── Stock History         /owner/store/inventory/movements   store.products
│   └── Physical Count        /owner/store/inventory/counts      store.stock.count  (P3)
├── Sales
│   ├── Invoices              /owner/store/sales                 store.pos
│   ├── Pending Payments      /owner/store/sales/pending         store.dues.collect
│   └── Returns & Refunds     /owner/store/sales/returns         store.reports
├── Purchases
│   ├── Purchase Orders       /owner/store/purchases/orders      store.purchase (P3)
│   ├── Purchase Entries      /owner/store/purchases             store.purchase
│   └── Supplier Payments     /owner/store/purchases/payments    store.suppliers
├── Suppliers                 /owner/store/suppliers             store.suppliers
├── Customers                 /owner/store/customers             store.customers
├── Expenses                  /owner/store/expenses              store.expenses
├── Reports                   /owner/store/reports               store.reports
└── Store Settings            /owner/store/settings              store.settings
```

Sidebar mein group ko collapsible/sub-items ke saath dikhane ke liye `NavGroup` type ko nested `children` support dena hoga (aaj sirf flat items hain). Purane `/owner/inventory` aur `/owner/suppliers` links ko `/owner/store/products` aur `/owner/store/suppliers` par redirect kar do (ya "Money" group se hata do). `/owner/expenses` gym expenses ke liye rahega, store expenses alag.

---

## 7. Open decisions (owner se confirm karna hai — build shuru karne se pehle)

| # | Sawal | Options | Recommendation |
|---|---|---|---|
| O1 | Membership fees par GST? Goods (supplement) GST 18% vs services 18% — combined bill par tax kaise? | (a) Alag-alag lines per HSN/SAC (b) Membership GST off, sirf goods par | **(a)** — line-level HSN/SAC, store settings mein `tax.enabled` + plan par GST rate |
| O2 | Walk-in udhaar? | (a) Nahi, sirf member (b) Haan, credit limit ke saath | **(a)** plan ke mutabik; walk-in ko pehle member-linked customer banao |
| O3 | Store credit limit check mein membership due bhi count ho? | (a) Nahi, sirf store due (b) Haan, total due (membership + store) | **(a)** MVP mein — warna member renewal ke baad protein nahi le paayega. UI par dono due dikhao |
| O4 | Store cash gym cash book mein jodein? | (a) Ek hi cash book, store cash bhi usme (b) Store ka alag daily counter | **(a)** — `cash_book` closing mein store cash collections/expenses/refunds add; warna cash tally match nahi hogi |
| O5 | Fractional qty (kg/g) MVP mein chahiye? | (a) Haan, numeric(12,3) abhi (b) Nahi, sab pcs | **(a)** — migration abhi sasta hai; kg/g units plan mein hain |
| O6 | Purani `purchases_legacy` aur purani `sales` demo rows | (a) Migrate karke rakho (b) Demo data hai to clean slate | **(b)** agar production data nahi hai; migration script dono handle karta hai |
| O7 | Product images/bills kahan store honge? | (a) Existing `/api/v1/media/upload` (b) Direct S3/R2 | **(a)** abhi; same storage abstraction |
| O8 | Composition scheme / GST off? | Invoice par "Composition taxable person, not eligible to collect tax" note + GST reports disable | Setting `tax.enabled=false` + `tax.composition_note` |
| O9 | Offline POS Phase 3 tak defer? | (a) Haan, pehle online MVP (b) Abhi | **(a)** — par `clientUuid` aur sync endpoints design abhi se ready hain |
| O10 | E-invoice / e-way bill | Abhi nahi (small retail); future | Future |

---

## 8. Suggested build order (existing codebase ke hisaab se, plan ke phases se mila kar)

**Step 0 — Foundations (1–2 din):** migration `0013` apply (branch DB), `lib/db/schema.ts` update, RLS block add + `npm run db:rls`, permissions keys + presets fix, nav group + route shells, `store_settings` service + defaults.

**Phase 1 — MVP (plan: 2–3 hafte):** Categories/Brands → Products (simple, opening stock, images) → Current stock + low/out badges → POS (barcode/search, cart, member/walk-in, line+bill discount with limit, Cash/UPI/Card, udhaar with credit limit) → invoice print/share (thermal + A4) → Sales list/detail/cancel → Store dashboard cards → staff permissions + cost hiding.

**Phase 2 — Operations (2–3 hafte):** Suppliers → Purchase entry (batch/expiry fields optional abhi, stock + cost update) → supplier payments/allocations → Customer dues + collection + ledger → Returns & refunds (+ credit notes) → Stock adjustment + approval + history → Expenses (store scope) → Reports (daily sales, sales summary, product, staff, stock, low stock, dues, payables, returns, discounts) + export.

**Phase 3 — Advanced (3–4 hafte):** Batch/expiry + FEFO enforcement + expired blocking + expiry report (agar Phase 2 mein bina FEFO ke simple lot chalaya tha) → Variants → POs + partial receive + PO PDF → Purchase returns → GST report + P&L → Trainer commission + combined membership+store bill → plan free products → Physical count → Loyalty → Offline POS (clientUuid + sync) → WhatsApp due/expiry/reorder reminders.

**Phase 4 — Future (plan §11):** member app online order/pickup, supplement subscription, multi-branch transfer (branch_id already ready), auto-reorder, Tally export, analytics.

---

## 9. Testing checklist additions (plan §10 se extra)

- [ ] Idempotent retry: same `clientUuid` do baar POST → ek hi invoice, second 200 replay
- [ ] FEFO split: lot A (qty 2) + lot B (qty 5), sell 5 → 2 rows in `sale_item_batches`, COGS sahi, lot A 0, lot B 2
- [ ] Expired lot sale block; non-expiry product default lot se bikta hai
- [ ] Return: 2 resellable + 1 damaged → stock +2, damaged movement, GST reversal, credit note balance, partial return dobara
- [ ] Cancel invoice: restock, payment reverse, credit note restore, return hone ke baad cancel blocked
- [ ] Udhaar: credit limit cross → block; part payment collect → status `partial` → `paid`; aging buckets sahi
- [ ] Credit note redeem: `used_amount` + `balance` update, `sale_payments.mode='store_credit'`, cancel par balance wapas
- [ ] Purchase: free qty 10+1 → batch qty 11, landed cost sahi; `products.cost_price` aur `avg_cost` update
- [ ] Supplier payment advance → allocate 2 invoices → `purchases.paid/due` match; delete payment reverse
- [ ] Manager PIN: reception 5% se zyada discount → block → manager PIN → approved; galat PIN 5 baar → lock
- [ ] Reception ke API response mein `costPrice` / `avgCost` / profit fields na hon (curl se check)
- [ ] Product delete (soft) ke baad bhi purani invoice reprint same dikhe (snapshot)
- [ ] Invoice numbers FY boundary (1 Apr) par reset; do parallel sales par duplicate nahi
- [ ] Combined bill: membership + product ek print par, payments dono tables mein split, cash book total sahi
- [ ] `products.stock = SUM(live batches)` reconciliation report zero drift

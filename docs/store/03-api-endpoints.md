# Store API Endpoints (`/api/v1/store/*`)

> **Conventions** (match existing `/api/v1/*` routes in `the-freak-gym`):
> - Auth: existing signed session cookie → `getSession()` / `requirePermission()` (`lib/auth/session.ts`). Every handler re-checks the specific store permission **and** `user.gymId`.
> - All DB access through `withTenant(gymId, tx)` (sets `app.gym_id` for RLS).
> - Validate with Zod; errors `{ "error": { "code", "message", "details" } }`; success `{ "data": … }` (or `{ ok: true, data }`).
> - Money: compute **only on the server** from `numeric` strings; never trust client totals. Return paise-safe 2-dp numbers/strings consistently.
> - Pages may call the same service functions directly (RSC) — the REST layer exists for POS offline/PWA, exports, cron and future mobile.
> - Every mutation writes `audit_logs` (`actor_id`, `action`, `entity`, `entity_id`, `before_json`, `after_json`, `at`).
> - **Permission keys** (new, see §5 in `04-plan-gaps-and-additions.md`):
>   `store.dashboard`, `store.pos`, `store.products`, `store.cost.view`, `store.discount`, `store.stock.adjust`, `store.stock.count`, `store.purchase`, `store.sales.cancel`, `store.sales.refund`, `store.dues.collect`, `store.suppliers`, `store.expenses`, `store.reports`, `store.profit.view`, `store.export`, `store.settings`, `store.customers`.
> - **Cost hiding is server-side:** list/detail serializers drop `costPrice`, `avgCost`, `margin`, `commission*` unless `store.cost.view`; profit reports require `store.profit.view`.
> - Pagination: `?page=1&limit=50` (max 200) + `total`. Dates: `from`/`to` ISO (`YYYY-MM-DD`, IST business days).
> - Sensitive actions (discount beyond limit, cancel, large adjustment, price override) accept `approval: { managerUserId, pin }`; server verifies PIN hash + `store_*` permission and logs the approver. (Columns added on `staff`: `approval_pin_hash`, `store_discount_limit`.)
> - Rate limit: login-style limiter on barcode lookup & PIN verify.

Legend: ✅ = build in MVP / Phase 1-2, 🟡 = Phase 2-3, 🔵 = Phase 3.

---

## 1. Catalog — Categories & Brands

| # | Method & path | Permission | Phase | Notes |
|---|---|---|---|---|
| 1.1 | `GET /categories?tree=1&includeInactive=0` | `store.products` (or `store.pos`) | ✅ | Flat or nested tree; each node: `id, name, parentId, productCount, children[]` |
| 1.2 | `POST /categories` `{ name, parentId?, sortOrder? }` | `store.products` | ✅ | 409 `CATEGORY_EXISTS` on duplicate sibling name |
| 1.3 | `PATCH /categories/[id]` `{ name?, parentId?, sortOrder?, isActive? }` | `store.products` | ✅ | Moving into own descendant → 422 `CATEGORY_CYCLE` |
| 1.4 | `DELETE /categories/[id]` | `store.products` | ✅ | Soft delete. **409 `CATEGORY_IN_USE`** if products/children linked (plan: delete only when unused) |
| 1.5 | `POST /categories/reorder` `{ items:[{id, sortOrder, parentId}] }` | `store.products` | 🟡 | Drag & drop |
| 1.6 | `GET /brands?q=` | `store.products` | ✅ | |
| 1.7 | `POST /brands` `{ name, logoUrl? }` | `store.products` | ✅ | |
| 1.8 | `PATCH /brands/[id]` / `DELETE /brands/[id]` | `store.products` | ✅ | Delete blocked if products linked (`BRAND_IN_USE`) |

## 2. Products

| # | Method & path | Permission | Phase | Notes |
|---|---|---|---|---|
| 2.1 | `GET /products?q=&categoryId=&brandId=&status=&stock=low\|out\|ok&page=&limit=&sort=name\|stock\|updated` | `store.products` (POS uses `?pos=1`) | ✅ | Search name/SKU/barcode (`pg_trgm`). POS variant returns only active + POS-safe fields (no cost) |
| 2.2 | `GET /products/[id]` | `store.products` | ✅ | Full detail: images, variants, batches summary, cost fields only with `store.cost.view` |
| 2.3 | `POST /products` | `store.products` | ✅ | Full payload (see UI spec §2.6). In one tx: product + images + variants + opening batch(es) + `stock_movements(opening)` + `products.stock` + audit |
| 2.4 | `PATCH /products/[id]` | `store.products` | ✅ | Price/name/desc/category/flags. **Stock is never accepted here.** Cost changes need `store.cost.view` |
| 2.5 | `DELETE /products/[id]` | `store.products` | ✅ | Soft delete (`deleted_at`). Blocked if live PO pending? otherwise allowed; history retained (FK RESTRICT) |
| 2.6 | `POST /products/[id]/duplicate` | `store.products` | 🟡 | Copy as inactive draft, new SKU/barcode, stock 0 |
| 2.7 | `POST /products/bulk` `{ ids[], action: activate\|deactivate\|delete }` | `store.products` | ✅ | Per-row result |
| 2.8 | `POST /products/import` (multipart xlsx/csv) | `store.products` | 🟡 | Dry-run validation → `{ valid, errors[{row,field,message}] }`; commit mode inserts/updates by SKU. Template columns documented |
| 2.9 | `GET /products/export?format=xlsx\|csv&…filters` | `store.export` | ✅ | Cost columns omitted without `store.cost.view` |
| 2.10 | `GET /products/by-barcode/[code]` | `store.pos` | ✅ | POS fast path (product OR variant barcode); returns `sellableQty`, `nearestExpiry` |
| 2.11 | `GET /products/[id]/stock-history` | `store.products` or `store.stock.adjust` | ✅ | Alias of 3.6 filtered by product |
| 2.12 | `POST /products/[id]/images` / `DELETE /products/[id]/images/[imageId]` | `store.products` | ✅ | Upload via existing `/api/v1/media/upload` then attach; max 5 |
| 2.13 | `POST /products/[id]/variants` · `PATCH /variants/[id]` · `DELETE /variants/[id]` | `store.products` | 🔵 | Variants CRUD (can also be saved through 2.3/2.4) |
| 2.14 | `GET /products/lookup?barcodes=a,b,c` | `store.pos` | 🟡 | Bulk lookup for offline catalog refresh |

## 3. Inventory

| # | Method & path | Permission | Phase | Notes |
|---|---|---|---|---|
| 3.1 | `GET /inventory/stock?categoryId=&stock=low\|out\|ok&q=` | `store.products` | ✅ | Product-wise qty, cost value (cost.view), selling value, status colour tag |
| 3.2 | `GET /inventory/batches?productId=&status=live\|expiring\|expired&days=30\|60\|90` | `store.products` | 🔵 | Batch no, expiry, qty_available, cost, purchase ref |
| 3.3 | `GET /inventory/expiry-report?days=30` (or `60`, `90`) | `store.reports` | 🔵 | Batch-wise, value at cost, sorted by expiry; also `expired=1` for already-expired stock |
| 3.4 | `GET /inventory/adjustments?from=&to=&reason=&status=` | `store.stock.adjust` | ✅ (+🟡 approval) | List with creator, approver |
| 3.5 | `POST /inventory/adjustments` `{ reason, note?, items:[{productId, variantId?, batchId?, qtyChange, note?}] }` | `store.stock.adjust` | ✅ | Negative needs batch; positive without batch creates new lot. If `Σ abs(qty) ≥ inventory.large_adjustment_qty` or reason input needs approval → `status='pending'` (stock unchanged until 3.7). Else approve immediately, write batches + movements + `products.stock` in one tx |
| 3.6 | `GET /inventory/movements?productId=&type=&from=&to=&page=` | `store.products` / `store.reports` | ✅ | Ledger: date, type, in, out, balance, unit cost, reference (`GYM-S-…` / `GYM-P-…`), reason, user |
| 3.7 | `POST /inventory/adjustments/[id]/approve` `{ approval? }` · `POST …/reject` `{ note }` | `store.stock.adjust` (owner or manager w/ PIN if self-created) | 🟡 | On approve: apply items atomically; optimistic lock `status='pending'` |
| 3.8 | `POST /inventory/counts` `{ note?, scope? }` → snapshot `stock_count_items` (system_qty per batch) | `store.stock.count` | 🔵 | Status `counting` |
| 3.9 | `GET /inventory/counts/[id]` · `PATCH /inventory/counts/[id]/items` `{ items:[{id, countedQty}] }` | `store.stock.count` | 🔵 | Difference = counted − system (generated column) |
| 3.10 | `POST /inventory/counts/[id]/approve` · `POST …/cancel` | `store.stock.count` (+ owner) | 🔵 | Approve creates adjustment (`count_mismatch`) + movements + marks approved |
| 3.11 | `GET /inventory/low-stock` | `store.products` | ✅ | Reorder suggestion: qty ≤ reorder_level, suggested = reorder_level×2 − qty (editable rule in settings) |
| 3.12 | `GET /inventory/reconciliation` | `store.reports` | 🟡 | Products where `products.stock ≠ SUM(variants/live batches qty)` → data drift detector |

## 4. POS & Sales

| # | Method & path | Permission | Phase | Notes |
|---|---|---|---|---|
| 4.1 | **`POST /sales`** — checkout | `store.pos` | ✅ | See request/response below. Server computes prices/discounts/tax/COGS, FEFO allocation, credit check, invoice no via `store_next_doc_no(gym,'sale')`, payments rows, audit. Idempotent on `clientUuid` → returns existing sale on replay (200) |
| 4.2 | `GET /sales?from=&to=&customerId=&staffId=&mode=&status=&q=&page=` | `store.pos` / `store.reports` | ✅ | Invoice list |
| 4.3 | `GET /sales/[id]` | `store.pos` | ✅ | Items (with batch allocation, tax breakup), payments, returns, history, linked membership invoice + payments if combined bill |
| 4.4 | `POST /sales/[id]/cancel` `{ reason, approval? }` | `store.sales.cancel` | ✅ | Block if any completed return exists. Tx: restock each `sale_item_batches` (qty − returned), movements `sale_return`/reason cancel, sales.status cancelled, paid → `credit_note` or refund per `refundMode` (cash/upi → negative marker in sale_payments), cancel linked invoice split if any. Full audit |
| 4.5 | `POST /sales/[id]/payments` `{ amount, mode, reference?, creditNoteId?, paidAt? }` | `store.dues.collect` | ✅ | Due collection (partial/full). Updates `sales.paid/due/status`. Mode `store_credit` redeems note. Overpayment → 422 |
| 4.6 | `POST /sales/[id]/returnable-items` → **GET** | `store.sales.refund` / `store.pos` | ✅ | Per sale line: remaining qty, batch split, refund value per unit (pro-rata discount + tax) |
| 4.7 | `POST /sales/[id]/returns` `{ reason, refundMode, items:[{saleItemId, batchId, qty, restockQty, damagedQty, reason}], restoreDue?, note? }` | `store.sales.refund` | ✅ | Tx: `sale_returns` + items, `sale_items.returned_qty`, restock → batch + `sale_movements(sale_return)`, damaged → movement `adjustment` (reason damaged) if it was in stock, credit note if `refundMode='credit_note'`, refund paid back capped by sale.paid (rest reduces due first), GST reversal computed from original snapshot, audit |
| 4.8 | `GET /returns?from=&to=&saleId=&reason=` · `GET /returns/[id]` | `store.reports` | ✅ | |
| 4.9 | `POST /returns/[id]/cancel` `{ reason }` → reverse restock/credit note | `store.sales.refund` | 🟡 | Optional; same-day mistakes |
| 4.10 | `GET /sales/[id]/invoice?format=json\|html\|pdf\|thermal` | `store.pos` | ✅ | Thermal 58/80 mm & A4 templates from settings; combined bill merges membership invoice JSON + store items |
| 4.11 | `POST /sales/[id]/share` `{ channel: "whatsapp"\|"sms", phone? }` | `store.pos` | ✅ | Uses existing message templates/logs infra; PDF link (signed, expiring) |
| 4.12 | `GET /held-bills` · `POST /held-bills` `{ label?, customerId?, cartJson }` · `DELETE /held-bills/[id]` | `store.pos` | ✅ | Scoped by staff (owner/manager can see all) |
| 4.13 | `GET /dues?bucket=0-7\|8-30\|30+&q=` | `store.dues.collect` / `store.reports` | ✅ | Customer-wise: total due, oldest due date, aging buckets, phone |
| 4.14 | `POST /dues/[customerId]/remind` `{ channel, saleIds? }` | `store.dues.collect` | 🟡 | WhatsApp/SMS due reminder template; logs in message_logs; rate-limited |
| 4.15 | `POST /credit-notes` (manual issue) · `GET /credit-notes?customerId=` · `POST /credit-notes/[id]/cancel` | `store.sales.refund` | 🟡 | Manual ₹ credit note (goodwill) |
| 4.16 | `POST /approvals/verify-pin` `{ action, pin, managerUserId? }` | logged-in staff | 🟡 | Returns short-lived approval token OR sensitive endpoints accept inline `approval` (recommended: inline, no token) |

### 4.1 Checkout example

```jsonc
// POST /api/v1/store/sales
{
  "clientUuid": "6f1c2a4e-8a0b-4c3e-9c2d-1b2c3d4e5f60",
  "customer": { "memberId": "…", "name": "Rahul Sharma", "phone": "9876543210" }, // or { "walkIn": { "name": "Amit", "phone": "" } }
  "items": [
    { "productId": "…", "variantId": "…", "qty": 1, "price": 5499, "discountPercent": 0 },
    { "productId": "…", "qty": 2, "discountPercent": 10 }
  ],
  "billDiscount": { "type": "amount", "value": 200 },
  "payments": [ { "mode": "cash", "amount": 4000 }, { "mode": "upi", "amount": 2916, "reference": "428913770021" } ],
  "credit": { "amount": 0, "dueDate": null },
  "creditNoteId": null,
  "approval": null,                    // { "managerUserId": "…", "pin": "1234" } if discount limit crossed
  "linkInvoice": null,                 // combined bill: { "invoiceId": "…" } membership invoice
  "source": "pos"                      // pos | offline_sync | member_app
}
// 201
{
  "data": {
    "id": "…", "invoiceNo": "GYM-S-2026-0148", "status": "paid",
    "subtotal": "7196.00", "discount": "279.80", "taxableValue": "5861.19",
    "cgst": "527.51", "sgst": "527.50", "igst": "0.00", "roundOff": "-0.20", "total": "6916.00",
    "paid": "6916.00", "due": "0.00", "dueDate": null,
    "items": [ { "id": "…", "productName": "Whey Protein 2kg", "qty": "1.000", "lineTotal": "5499.00",
                 "batches": [ { "batchId": "…", "batchNo": "CH24A", "expiryDate": "2027-08-08", "qty": "1.000", "unitCost": "4100.00" } ] } ],
    "payments": [ { "mode": "cash", "amount": "4000.00" }, { "mode": "upi", "amount": "2916.00" } ],
    "warnings": [ "Creatine batch CR-0912 expires in 12 days" ]
  }
}
// 409/422 codes: INSUFFICIENT_STOCK | EXPIRED_BATCH_ONLY | DISCOUNT_LIMIT_EXCEEDED | CREDIT_LIMIT_EXCEEDED |
//                UDHAAR_MEMBER_ONLY | PRODUCT_INACTIVE | APPROVAL_INVALID | DUPLICATE_CLIENT_UUID(200 replay)
```

**Checkout transaction order (server):**
1. Idempotency check on `(gym_id, client_uuid)`.
2. Lock product rows (`SELECT … FOR UPDATE`, ordered by product_id to avoid deadlocks) → re-check active + stock (unless negative allowed).
3. Resolve customer (member lookup / walk-in upsert by phone if given).
4. Compute line prices from DB (ignore client price unless price-override permission + within limit), discounts (product × role limits), tax (inclusive/exclusive, CGST+SGST vs IGST by place of supply), round-off to nearest rupee (setting).
5. Credit/udhaar check against `store_customers.credit_limit` + credit_days.
6. FEFO lot allocation per line: `SELECT … FROM stock_batches WHERE product_id=? AND variant_id IS NOT DISTINCT FROM ? AND qty_available > 0 AND (expiry_date IS NULL OR expiry_date >= today) ORDER BY expiry_date NULLS LAST, created_at FOR UPDATE` → one `sale_item_batches` row per lot consumed.
7. Insert `sales`, `sale_items`, `sale_item_batches`, decrement `stock_batches.qty_available`, insert one `stock_movements` per lot (`type='sale'`, `balance_after` from locked product/variant stock), update `products.stock` (and `product_variants.stock`), snapshot `cost_price`, `commission_*`.
8. Insert `sale_payments`, redeem credit notes, update `sales.paid/due/status`.
9. If `linkInvoice`: verify invoice belongs to member & is `issued`; store `sales.invoice_id`; keep membership payment in `payments` and store payment in `sale_payments` (no double counting).
10. Audit log + return invoice payload.

## 5. Purchases

| # | Method & path | Permission | Phase | Notes |
|---|---|---|---|---|
| 5.1 | `GET /purchase-orders?status=&supplierId=&from=&to=` · `GET /purchase-orders/[id]` | `store.purchase` | 🔵 | |
| 5.2 | `POST /purchase-orders` `{ supplierId, expectedDate?, notes?, items:[{productId, variantId?, qty, rate, gstPercent}] }` | `store.purchase` | 🔵 | `po_no` auto; totals server-computed |
| 5.3 | `PATCH /purchase-orders/[id]` (draft/partially received only) · `DELETE /purchase-orders/[id]` (draft) | `store.purchase` | 🔵 | |
| 5.4 | `POST /purchase-orders/[id]/send` → status `sent`, `sent_at` · `POST …/cancel` | `store.purchase` | 🔵 | |
| 5.5 | `GET /purchase-orders/[id]/pdf` | `store.purchase` | 🔵 | A4 PO PDF; `POST …/share` for WhatsApp |
| 5.6 | **`POST /purchases`** — goods received / purchase entry | `store.purchase` | ✅ | Body below. Tx: purchase + items + batches + movements(`purchase`) + products.stock + avg_cost + cost_price (per `inventory.cost_method`) + PO received_qty/status + initial payment allocation + audit |
| 5.7 | `POST /purchase-orders/[id]/receive` `{ items:[{poItemId, qty, rate?, batchNo, expiryDate?, mrp?, sellingPrice?}], supplierInvoiceNo?, supplierInvoiceDate?, otherCharges?, payments? }` | `store.purchase` | 🔵 | Partial allowed: creates a purchase linked to PO, increments `purchase_order_items.received_qty`, PO status → `partially_received` / `received` |
| 5.8 | `GET /purchases?from=&to=&supplierId=&status=&paymentStatus=paid\|partial\|due` · `GET /purchases/[id]` | `store.purchase` | ✅ | Cost fields visible only with `store.cost.view` (purchase perms imply it by default preset) |
| 5.9 | `PATCH /purchases/[id]` | `store.purchase` | 🟡 | Limited: notes, attachment, supplier invoice no. Quantities/cost editing → cancel & re-enter only |
| 5.10 | `POST /purchases/[id]/cancel` `{ reason, approval? }` | `store.purchase` (+ owner if paid>0) | ✅ | Only if no batch has been consumed (qty_available == qty_in per lot) and no payments allocated; reverses batches, movements, stock, avg cost recompute, audit |
| 5.11 | `POST /purchases/[id]/attachment` (multipart) | `store.purchase` | ✅ | Photo/PDF of supplier invoice; ≤ 5 MB; stored via media upload |
| 5.12 | `POST /purchases/[id]/returns` `{ reason, settlement, items:[{purchaseItemId, batchId, qty, rate?}] }` | `store.purchase` | 🟡 | Supplier return: batches decrease, movements `purchase_return`, `purchases.due` reduced (adjust_payable) or supplier advance created (refund) |
| 5.13 | `GET /purchase-returns?from=&to=&supplierId=` | `store.purchase` | 🟡 | |

### 5.6 Purchase entry example

```jsonc
// POST /api/v1/store/purchases
{
  "supplierId": "…", "supplierInvoiceNo": "MB/26-27/0912", "supplierInvoiceDate": "2026-12-10",
  "purchaseDate": "2026-12-12", "purchaseOrderId": null,
  "items": [
    { "productId": "…", "variantId": null, "qty": 10, "freeQty": 1, "rate": 4100, "gstPercent": 18,
      "discountAmount": 0, "mrp": 5999, "sellingPrice": 5499, "batchNo": "CH24A", "expiryDate": "2027-08-08" }
  ],
  "discount": 0, "otherCharges": 250, "roundOff": 0,
  "payments": [ { "mode": "upi", "amount": 20000, "reference": "…" } ],
  "note": "Transport ₹250 allocated by value"
}
// 201 → { id, purchaseNo: "GYM-P-2026-0007", total, paid, due, batches:[…] }
```
Costing: line taxable = `qty*rate − discount`; GST per line (IGST if `suppliers.state_code != store.state_code`); `other_charges` allocated pro-rata by taxable value; landed unit cost = `(taxable + allocated_charges) / (qty + free_qty)` (free qty units carry cost too); `products.cost_price` ← last landed cost (setting `last`) and `avg_cost` ← weighted average over stock on hand; batch rows get `cost_price = landed cost`.

## 6. Suppliers & supplier payments

| # | Method & path | Permission | Phase | Notes |
|---|---|---|---|---|
| 6.1 | `GET /suppliers?q=&hasDue=1` | `store.suppliers` | ✅ | Includes `outstanding`, `advance` |
| 6.2 | `POST /suppliers` `{ name, company?, phone?, email?, gstin?, stateCode?, address?, paymentTermsDays?, openingBalance?, notes? }` | `store.suppliers` | ✅ | GSTIN format validation |
| 6.3 | `GET /suppliers/[id]` · `PATCH /suppliers/[id]` · `DELETE /suppliers/[id]` (soft; blocked if balance ≠ 0 or live purchases) | `store.suppliers` | ✅ | |
| 6.4 | `GET /suppliers/[id]/ledger?from=&to=` | `store.suppliers` | ✅ | Running ledger: purchases (+), payments (−), returns (−), opening balance → closing payable/advance |
| 6.5 | `GET /suppliers/payables` | `store.suppliers` | ✅ | Supplier-wise outstanding + aging by purchase date / payment terms |
| 6.6 | `GET /supplier-payments?supplierId=&from=&to=` | `store.suppliers` | ✅ | |
| 6.7 | **`POST /supplier-payments`** `{ supplierId, amount, mode, paidOn, reference?, note?, allocations?:[{purchaseId, amount}] }` | `store.suppliers` | ✅ | No allocations → whole amount goes to advance (`unallocated_amount`). Tx: payment + allocations + update `purchases.paid/due` |
| 6.8 | `POST /supplier-payments/[id]/allocate` `{ allocations:[{purchaseId, amount}] }` | `store.suppliers` | ✅ | Allocate advance against dues; Σ allocations ≤ amount |
| 6.9 | `DELETE /supplier-payments/[id]` (cancel) | `store.suppliers` (+ owner if allocated) | ✅ | Un-allocates, reverses purchases.paid/due, soft delete, audit |

## 7. Customers

| # | Method & path | Permission | Phase | Notes |
|---|---|---|---|---|
| 7.1 | `GET /customers?q=&type=member\|walk_in&hasDue=1&page=` | `store.customers` (POS: own subset) | ✅ | Members (auto-provisioned rows + unlinked members merged in search) and walk-ins |
| 7.2 | `GET /customers/search?q=` (POS picker) | `store.pos` | ✅ | Unified: members + walk-ins by name/phone/member code, returns due + credit limit |
| 7.3 | `POST /customers` `{ name, phone, email? }` | `store.pos` / `store.customers` | ✅ | Walk-in. 409 `PHONE_EXISTS` → return existing row with `existing: true` |
| 7.4 | `GET /customers/[id]` | `store.customers` | ✅ | Profile: totals, due, credit limit/days, favourite products, last purchase, linked member id |
| 7.5 | `PATCH /customers/[id]` `{ name?, phone?, email?, creditLimit?, creditDays?, notes? }` | `store.customers` | ✅ | Credit limit change audit-logged; reduce below outstanding allowed but blocks new udhaar |
| 7.6 | `GET /customers/[id]/purchases?page=` | `store.customers` | ✅ | Sales with items |
| 7.7 | `GET /customers/[id]/ledger` | `store.customers` | ✅ | Sales (+), payments (−), returns (−), credit notes (+/−) → closing due |
| 7.8 | `GET /customers/[id]/loyalty` · `POST /customers/[id]/loyalty/adjust` | `store.customers` | 🔵 | Ledger + manual adjust |

## 8. Expenses (store scope)

| # | Method & path | Permission | Phase | Notes |
|---|---|---|---|---|
| 8.1 | `GET /expenses?month=YYYY-MM&category=&from=&to=` | `store.expenses` / `store.reports` | ✅ | `scope='store'` only; existing gym Expenses page keeps `scope='gym'` (add "Store" filter there) |
| 8.2 | `POST /expenses` `{ category, amount, date, mode, note?, attachmentUrl? }` | `store.expenses` | ✅ | Categories: rent, electricity, packaging, transport, salary, marketing, other (validated list, settings-overridable) |
| 8.3 | `PATCH /expenses/[id]` · `DELETE /expenses/[id]` (soft) | `store.expenses` | ✅ | |
| 8.4 | `GET /expenses/summary?month=YYYY-MM` | `store.expenses` | ✅ | Category-wise totals |

## 9. Dashboard & Reports

| # | Method & path | Permission | Phase | Notes |
|---|---|---|---|---|
| 9.1 | `GET /dashboard?range=7\|30` | `store.dashboard` | ✅ | One payload: today sales + bill count, today profit (`store.profit.view` only), week/month sales, pending dues, supplier payable, low/out alerts, expiry buckets 30/60/90 + expired, 7/30-day graph, top 5 products, category pie, payment-mode split, last 10 invoices |
| 9.2 | `GET /reports/sales-daily?date=` | `store.reports` | ✅ | Total bills, gross, discount, tax, net, mode-wise split, staff-wise |
| 9.3 | `GET /reports/sales-summary?from=&to=&groupBy=day\|week\|month` | `store.reports` | ✅ | Trend series |
| 9.4 | `GET /reports/products?from=&to=&categoryId=&brandId=&sort=qty\|revenue\|profit` | `store.reports` | ✅ | Qty, revenue, COGS, profit (profit column requires `store.profit.view`) |
| 9.5 | `GET /reports/staff?from=&to=&staffId=` | `store.reports` | ✅ | Sales, bills, discount given, commission earned (see salary/commission report) |
| 9.6 | `GET /reports/category-brand?from=&to=` | `store.reports` | ✅ | |
| 9.7 | `GET /reports/pnl?from=&to=` | `store.profit.view` | 🟡 | Sales (ex-tax) − COGS − store expenses; optionally split membership vs store; "free items" cost shown as promo expense |
| 9.8 | `GET /reports/stock?categoryId=&asOf=` | `store.reports` | ✅ | Qty on hand, value at cost (cost.view) and at selling price |
| 9.9 | `GET /reports/low-stock` | `store.reports` | ✅ | With reorder suggestion |
| 9.10 | `GET /reports/expiry?days=30\|60\|90` | `store.reports` | 🔵 | Batch-wise + value at risk |
| 9.11 | `GET /reports/dead-stock?days=60\|90` | `store.reports` | 🟡 | Live stock with zero sales in window; value blocked |
| 9.12 | `GET /reports/gst?month=YYYY-MM` | `store.reports` (+ `store.profit.view` for purchase ITC) | 🔵 | GSTR-1 style: B2C summary rate-wise (taxable, CGST, SGST, IGST), HSN summary (from line snapshots), nil/exempt, composition note; purchase GST for ITC reconciliation; CSV export for filing |
| 9.13 | `GET /reports/dues?buckets=0-7,8-30,30+` | `store.reports` | ✅ | Customer-wise aging; include/exclude membership dues via `?source=store\|all` |
| 9.14 | `GET /reports/payables` | `store.reports` | ✅ | Supplier-wise aging |
| 9.15 | `GET /reports/returns?from=&to=&reason=` | `store.reports` | ✅ | Reason-wise, refund mode-wise, credit note outstanding |
| 9.16 | `GET /reports/discounts?from=&to=&staffId=` | `store.reports` | ✅ | Staff-wise discount ₹ and %, approvals used |
| 9.17 | `GET /reports/credit-notes?status=active\|used\|expired` | `store.reports` | 🟡 | Outstanding liability |
| 9.18 | `GET /reports/commissions?from=&to=&staffId=` | `store.reports` | 🔵 | Trainer-wise commission from `sale_items` snapshots; export to salary report |
| 9.19 | `GET /reports/export?type=<report>&format=xlsx\|pdf&…filters` | `store.export` | ✅ | One generic exporter (reuse `lib/os/xlsx.ts` + `lib/os/pdf.tsx` patterns). `format=json` on any report endpoint returns raw rows |
| 9.20 | `GET /reports/reorder-suggestions` | `store.reports` | 🟡 | Low stock + sales velocity (last N days) → suggested qty; "Create PO" deep link |

## 10. Settings

| # | Method & path | Permission | Phase | Notes |
|---|---|---|---|---|
| 10.1 | `GET /settings` | `store.settings` | ✅ | All keys merged with defaults |
| 10.2 | `PATCH /settings` `{ key: value, … }` | `store.settings` (owner only by preset) | ✅ | Validated per key (Zod); audit log old→new |
| 10.3 | `POST /settings/upi-qr` (multipart) | `store.settings` | ✅ | Stores URL into `payments.upi_qr_url` |
| 10.4 | `POST /settings/logo` (multipart) | `store.settings` | ✅ | |
| 10.5 | `POST /settings/test-print` | `store.settings` | 🟡 | Returns sample thermal/A4 payload for print preview |

## 11. Offline sync (Phase 3)

| # | Method & path | Permission | Phase | Notes |
|---|---|---|---|---|
| 11.1 | `GET /sync/pull?since=<iso>` | `store.pos` | 🔵 | Delta: active products + variants + barcodes + sellable qty per batch (no cost), customers/members subset, categories, settings needed at POS, staff-held bills, last `serverTime` cursor |
| 11.2 | `POST /sync/push` `{ sales:[<checkout payload>…] }` | `store.pos` | 🔵 | Processes each with its `clientUuid` independently; per-item result `{ clientUuid, status: "created"\|"duplicate"\|"rejected", code?, saleId? }`. Rejections never roll back other sales |

## 12. Member-facing (Phase 3, future)

| # | Method & path | Permission | Phase | Notes |
|---|---|---|---|---|
| 12.1 | `GET /api/v1/member/store/catalog` | member session | 🔵 | `products.show_in_member_app = true`, active, in stock; no cost |
| 12.2 | `GET /api/v1/member/store/purchases` | member session | 🔵 | Member's store invoices + dues |

## 13. Existing endpoints that must change (not new)

| Existing surface | Change |
|---|---|
| `lib/auth/permissions.ts` (`PERMISSIONS`, `PERMISSION_LABELS`, `PRESET_PERMISSIONS`) | Add store permission keys + preset defaults; fix `overrides?.length` fallback bug; extend `applyAccessLevel` |
| `app/actions/staff.ts` + `components/os/staff/StaffBoard.tsx` | Store permission toggles, `store_discount_limit`, approval PIN setup/reset |
| `app/actions/inventory.ts` + `components/os/inventory/InventoryBoard.tsx` | Equipment/lockers stay; the old product form (name/mrp/cost/stock/lowStockAt) is replaced by the new Store product form (or redirect `/owner/inventory` → `/owner/store/products`) |
| `/owner/suppliers`, `/owner/expenses` pages | Redirect to store pages or keep as gym-vs-store scoped views (`expenses.scope`) |
| `app/api/v1/media/upload/route.ts` | Reuse for product images, attachments (check size/type limits for images ≤2 MB) |
| `app/api/v1/reports/export/route.ts` | Either add store report types or add the dedicated store exporter |
| `lib/os/nav.ts` | New **STORE** group (see gaps doc §6) |
| `app/(os)/owner/store/[[...slug]]/page.tsx` | Replace placeholder with real sub-routes; remove `requirePermission("inventory.manage")` gate |
| `lib/db/rls.sql` | Add RLS block from `01-store-module.sql` |

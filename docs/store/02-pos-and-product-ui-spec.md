# Store UI Spec — POS Billing + Add Product

> Visual mockup: [`02-mockups.html`](./02-mockups.html) (open in browser → tabs: POS Billing, Payment Modal, Add Product).
> Tokens/classes: existing Freak OS theme (`--os-*` in `app/globals.css`, `.os-btn`, `.os-input`, `.os-select`, `StatCard`, `PageHeader`).
> Route: `/owner/store/pos` and `/owner/store/products/new` (both replace the current `store/[[...slug]]` placeholder).

---

## 1. POS Billing — `/owner/store/pos`

**Goal:** receptionist 3 actions mein bill complete kare — scan/search → qty → Pay (F8). Tablet landscape pe bhi chale.

### 1.1 Layout

| Zone | Content |
|---|---|
| Top strip | Search box (always focused, F2 refocus), Online/Offline pill, **Hold (F7)**, **Resume (n)**, logged-in staff chip (auto `sales.created_by`) |
| Left · categories | Horizontal scrollable chips: All + top-level categories (children filter ek dropdown mein) |
| Left · product grid | 4-col (desktop) / 3-col (tablet). Card: thumb, name + variant, selling price (incl. tax), stock badge — green `In stock`, yellow `Low`, red `Out`, grey `Expiring in N days`. **Out-of-stock + expired-only cards disabled.** Tap/Enter → add 1 qty (or increase qty) |
| Right · customer | Walk-in (default, name/phone optional) **ya** Member chip: name, member code, phone, total store due, credit limit + available credit. `Change (F3)` opens picker |
| Right · cart | Line: name, variant, batch/expiry hint, qty stepper `− 1 +`, line discount (₹/% within limit), remove, line total. Empty state: "Scan a barcode or tap a product" |
| Right · totals | Subtotal, discounts, taxable value, CGST/SGST or IGST, round-off, **Total** (big, tabular nums) |
| Right · payment | Mode segment: Cash · UPI · Card · Split · Udhaar (disabled for walk-in). Cash → "Cash given" + "Change". Big `Pay ₹X (F8)` |
| Bottom | Shortcut legend |

### 1.2 Keyboard shortcuts

| Key | Action |
|---|---|
| `F2` | Focus search |
| `Enter` (in search) | Add exact barcode/SKU match, else add top result; if search empty → open pay |
| `F3` | Customer picker |
| `F4` | Bill-level discount |
| `F6` | Focus qty of last line |
| `F7` | Hold bill |
| `F8` | Open payment modal |
| `F9` | Resume held bills |
| `Delete` | Remove focused line |
| `Esc` | Close modal, else clear bill (confirm if items) |
| `+` / `-` | Qty of focused line |

USB barcode scanner = keyboard wedge; search box auto-focus + 250 ms debounce on typed text, instant lookup on scanner-speed input (`/api/v1/store/products/by-barcode/[code]`).

### 1.3 Product search / grid data

- `GET /api/v1/store/products?q=&categoryId=&inStock=true&limit=24&pos=1` → returns only POS-safe fields.
- **Cost, avg cost, margin never sent to POS role without `store.cost.view`.**
- Stock shown = sum of sellable batch qty (exclude expired lots). If `track_expiry` and nearest expiry ≤ 30 days → "Exp 12d" amber tag.

### 1.4 Customer picker (F3)

Tabs: **Members** (search name / phone / member code, via existing members table) · **Walk-in** (name + phone optional, saved to `store_customers` if phone given, else anonymous sale with `customer_id = null`).
On selecting a member: show `store due` + membership due (unified due from view), credit limit, credit days. First purchase auto-creates the linked `store_customers` row.

### 1.5 Discounts

- Line discount: ₹ or % toggle; bill discount: ₹ or %.
- **Effective max % per line/bill = min(product.max_discount ?? 100, role limit)** — role limit from `staff.store_discount_limit` (owner = 100).
- Cross hone par modal: Manager select + **Manager PIN** + optional reason → `sales.discount_approved_by`, `discount_reason` save hote hain; approval audit log mein.
- Discount never makes line total negative; bill discount allocated pro-rata across lines for GST.

### 1.6 Payment modal (F8)

| Mode | Behaviour |
|---|---|
| Cash | Given amount (quick denoms ₹500/₹1,000/₹2,000/Exact), change = given − due. Save with `paid ≥ due` only |
| UPI | Store UPI QR + amount locked; optional txn ref |
| Card | Amount + last 4 / auth ref (manual, no gateway in MVP) |
| Split | Rows of `[mode] [amount] [ref]`; `+ Add payment mode`; Confirm enabled only when `SUM(payments) + credit = total`. Store credit mode uses an active credit note |
| Udhaar | Member only. Input = remaining unpaid amount (default full due), due date = today + `customer.credit_days` (editable by manager). Block if `outstanding + newDue > credit_limit` |
| Store credit | Auto-suggest customer's active credit notes (FIFO by expiry); redeems `store_credit_notes.used_amount` + `sale_payments(mode='store_credit', credit_note_id)` |

After save: modal → success state with **Print (thermal/A4)** · **WhatsApp** · **SMS** · **PDF** · **New bill**. Auto-print follows `invoice.auto_print`.

### 1.7 Client-side validations (server repeats ALL of them)

- Qty ≤ sellable stock unless `product.allow_negative_stock`; expired batch kabhi nahi.
- Product `status = active`; price override allowed only if staff has `store.discount` and within limit (price change is treated as discount).
- Udhaar: member only + credit limit.
- `clientUuid` (uuid v4) generated once per checkout → idempotent retry / offline sync.

### 1.8 Offline (Phase 3)

- IndexedDB (Dexie) caches: catalog, customers (member subset), settings, held bills. Sales queue with `clientUuid`; top strip shows `Offline · 3 pending`. Reconnect → `POST /api/v1/store/sync/push`; conflicts (stock exhausted) return per-sale result → staff resolves (convert to due / refund) — never silently drop.

### 1.9 Hold / resume

`POST /api/v1/store/held-bills { label, customerId, cartJson }`; resume loads cart, then revalidates price/stock (toast if something changed or went out of stock).

---

## 2. Add Product — `/owner/store/products/new` (and `/[id]/edit`)

Two-column: main form (sections A–E as cards) + sticky right rail (live preview, margin card, checklist). Footer sticky: `Cancel` · `Save & Add Another` · `Save Product` (`Ctrl+S`). Draft auto-saved to localStorage (not DB).

### 2.1 Section A — Basic Info

| Field | Control | Required | Rules / notes |
|---|---|---|---|
| Product name | text | ✅ | 2–120 chars, trimmed |
| SKU | text + `Regenerate` | auto | Auto pattern `CAT-BRAND-SIZE-0NN`; editable; unique per gym (case-insensitive) → server 409 `SKU_TAKEN` |
| Barcode | text + `Scan` + `Generate` | ❌ | Scanner ke saath focus; unique per gym; `Generate` = EAN-13 (prefix `20` internal) |
| Category | select (tree indented) + `+ New` | ✅ | Inline create (name + parent) |
| Brand | select + `+ New` | ❌ | Inline create (name only) |
| Description | textarea | ❌ | ≤ 1,000 chars |
| Photos | uploader grid | ❌ | Max 5 · jpg/png/webp · ≤ 2 MB · first = primary; drag reorder; reuses `/api/v1/media/upload` |
| Status | segmented Active / Inactive | ✅ | Default Active |

### 2.2 Section B — Pricing & Tax

| Field | Control | Required | Rules / notes |
|---|---|---|---|
| Purchase price (cost) | money | ✅ | **Only rendered & accepted for roles with `store.cost.view`**; others → field hidden, API strips it, update keeps old value |
| MRP | money | ✅ | ≥ 0 |
| Selling price | money | ✅ | ≥ 0; warn (not block) if selling < cost |
| GST % | select 0/5/12/18/28 | ✅ | Default from `store_settings.tax.default_percent`; disabled if `tax.enabled = false` |
| HSN code | text | ❌ | 4/6/8 digits |
| Price inclusive of tax? | toggle | ✅ | Default from `tax.inclusive_default`. Inclusive → taxable = price / (1 + gst/100). Exclusive → tax added at bill |
| Max discount allowed (%) | number 0–100 | ❌ | `null` = no product-level cap; effective cap = min(product, role limit) |

Live margin card (only with `store.cost.view`): cost ex-tax, selling ex-tax, profit/unit, margin %, stock value at cost.

### 2.3 Section C — Inventory Settings

| Field | Control | Default | Notes |
|---|---|---|---|
| Unit | select pcs/kg/g/packet/bottle/box/pair/set | pcs | kg/g → qty allows 3 decimals |
| Opening stock | number ≥ 0 (3 dp) | 0 | **Create only**; edit screen read-only and shows link "Adjust stock". Writes `stock_movements(type='opening')` + default batch |
| Reorder level | number ≥ 0 | 5 (setting) | ≤ reorder → yellow LOW badge |
| Opening batch no. | text | — | Visible when `track_batch` ON |
| Opening expiry date | date | — | Visible when `track_expiry` ON; past date → warning "already expired, sale blocked" |
| Opening cost / unit | money | = cost | Batch landed cost |
| Track expiry | toggle | OFF (ON for supplement categories) | |
| Track batches | toggle | OFF (`track_expiry` ON ⇒ auto ON) | |
| Allow negative stock | toggle | OFF | |

### 2.4 Section D — Variants (optional)

- Toggle "This product has variants" → base price/stock inputs hidden; variants table shown.
- Columns: Variant name* · attributes (Flavour / Size / Colour — from category template, free text allowed) · SKU (auto, editable) · Barcode · MRP · Selling · Cost (cost.view) · Opening stock (create only) · opening batch/expiry if tracking ON · remove.
- `+ Add variant row`, `+ Bulk add` (e.g. 3 flavours × 2 sizes = 6 rows auto-generated).
- Validation: ≥ 1 complete row when toggle ON; SKU/barcode unique across product + variants; variant names unique within product.
- Variant stock rules: `products.stock = SUM(variants.stock)`; purchase/sale lines carry `variant_id`.

### 2.5 Section E — Gym-specific

| Field | Control | Notes |
|---|---|---|
| Trainer commission % | number 0–100 | Snapshot on `sale_items.commission_percent` at sale time |
| Show in member app | toggle | Drives member catalog API (`show_in_member_app`) |
| Free with membership plan | toggle | ON → plan mapping multi-select (Phase 3, `plan_free_products`) |

### 2.6 Submit payload (shape)

```jsonc
{
  "name": "Whey Protein 2kg", "sku": "WHY-2KG-CHO", "barcode": "8901234567890",
  "categoryId": "…", "brandId": "…", "description": "…", "status": "active",
  "images": [{ "url": "…", "sortOrder": 0 }],
  "costPrice": 4100, "mrp": 5999, "sellingPrice": 5499, "gstPercent": 18,
  "hsnCode": "2106", "taxInclusive": true, "maxDiscount": 15,
  "unit": "pcs", "openingStock": 6, "reorderLevel": 5,
  "openingBatch": { "batchNo": "CH24A", "expiryDate": "2027-08-08", "costPrice": 4100 },
  "trackExpiry": true, "trackBatch": true, "allowNegativeStock": false,
  "trainerCommission": 5, "showInMemberApp": true, "isFreeWithPlan": false,
  "variants": [] // or [{ name, attributes, sku, barcode, mrp, price, costPrice, stock, openingBatch }]
}
```

Response: `201 { id, sku, variantIds[] }`. All money sent as numbers, stored as `numeric(12,2)`.

### 2.7 Duplicate product (row action)

`POST /api/v1/store/products/[id]/duplicate` → copies fields, images, variants; name gets " (Copy)", SKU/barcode regenerated / cleared, opening stock = 0, status = inactive (draft) so it never appears on POS until reviewed.

### 2.8 Product list screen (reference)

Columns: photo · name (+ variant count) · SKU · category · stock (badge colour) · selling price · status. Filters: search, category, brand, stock status (ok/low/out), active/inactive. Bulk: import CSV/XLSX, export, activate/deactivate, soft delete. Row: edit, duplicate, stock history, delete.

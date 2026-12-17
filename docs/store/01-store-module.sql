-- =====================================================================
-- 0013_store_module.sql  (proposed migration — FREAK OS Store module)
-- =====================================================================
-- Target : PostgreSQL 15+ (Supabase / Neon), Drizzle migrations folder
--         lib/db/migrations/  (generate with drizzle-kit after schema.ts
--         is updated; this file is the reviewed source of truth).
--
-- Conventions (same as 0000_init.sql):
--   * every business table carries gym_id  -> RLS tenant isolation
--   * money  = numeric(12,2)               (avg cost = numeric(12,4))
--   * qty    = numeric(12,3)               (kg / g / loose units allowed)
--   * dates  = date (IST business day), events = timestamptz
--   * soft delete = deleted_at timestamptz (NOT is_deleted)
--   * audit = existing audit_logs(actor_id, action, entity, entity_id,
--             before_json, after_json, at) — reused as-is
--
-- Tables that ALREADY exist in 0000/0001/0002 and are EXTENDED here:
--   products, sale_items, sales, suppliers, purchases, expenses, staff
-- `purchases` is replaced by a proper header + purchase_items model; the
-- old flat table is kept as `purchases_legacy` until verified.
--
-- Run inside a transaction. Apply RLS (section at the end) to
-- lib/db/rls.sql as well, then `npm run db:rls`.
-- =====================================================================

begin;

create extension if not exists pg_trgm;

-- ---------------------------------------------------------------------
-- 0. Enums
-- ---------------------------------------------------------------------
create type store_product_status     as enum ('active', 'inactive');
create type product_unit             as enum ('pcs', 'kg', 'g', 'packet', 'bottle', 'box', 'pair', 'set');
create type store_customer_type      as enum ('member', 'walk_in');
create type store_sale_status        as enum ('paid', 'partial', 'due', 'cancelled');
create type store_payment_mode       as enum ('cash', 'upi', 'card', 'netbanking', 'cheque', 'online', 'store_credit');
create type store_refund_mode        as enum ('cash', 'upi', 'card', 'netbanking', 'credit_note');
create type store_return_reason      as enum ('damaged', 'wrong_item', 'expired', 'customer_refused', 'other');
create type stock_movement_type      as enum ('opening', 'purchase', 'sale', 'sale_return', 'purchase_return', 'adjustment', 'count');
create type stock_adjustment_reason  as enum ('damaged', 'expired', 'lost', 'count_mismatch', 'sample', 'other');
create type stock_adjustment_status  as enum ('pending', 'approved', 'rejected', 'cancelled');
create type stock_count_status       as enum ('counting', 'review', 'approved', 'cancelled');
create type purchase_order_status    as enum ('draft', 'sent', 'partially_received', 'received', 'cancelled');
create type purchase_status          as enum ('draft', 'received', 'cancelled');

-- NOTE: existing `payment_mode` (cash, upi, card, netbanking, cheque, online)
-- is reused for SUPPLIER payments. Store customer payments use
-- store_payment_mode (adds `store_credit`). "Udhaar" is NOT a payment mode —
-- it is simply paid = 0, due = total, status = 'due' on the sale.


-- ---------------------------------------------------------------------
-- 1. Categories & brands
-- ---------------------------------------------------------------------
create table store_categories (
  id          uuid primary key default gen_random_uuid(),
  gym_id      uuid not null references gyms(id) on delete cascade,
  parent_id   uuid references store_categories(id) on delete restrict,
  name        text not null check (length(btrim(name)) between 1 and 80),
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (parent_id is null or parent_id <> id)
);
create index store_categories_gym_idx on store_categories (gym_id, parent_id, sort_order);
create unique index store_categories_root_name_uq
  on store_categories (gym_id, lower(name)) where parent_id is null and deleted_at is null;
create unique index store_categories_child_name_uq
  on store_categories (gym_id, parent_id, lower(name)) where parent_id is not null and deleted_at is null;
-- tree cycles are prevented in the service layer (recursive CTE check on move)

create table store_brands (
  id          uuid primary key default gen_random_uuid(),
  gym_id      uuid not null references gyms(id) on delete cascade,
  name        text not null check (length(btrim(name)) between 1 and 80),
  logo_url    text,
  is_active   boolean not null default true,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index store_brands_name_uq on store_brands (gym_id, lower(name)) where deleted_at is null;


-- ---------------------------------------------------------------------
-- 2. Products  (ALTER existing `products` from 0001_os_p2_ops)
-- ---------------------------------------------------------------------
-- old columns: id, gym_id, name, sku, mrp, cost, gst_percent, stock(int),
--              low_stock_at, created_at
alter table products rename column cost        to cost_price;
alter table products rename column low_stock_at to reorder_level;
alter table products alter column stock type numeric(12,3) using stock::numeric(12,3);

alter table products
  add column selling_price       numeric(12,2) not null default 0,
  add column barcode             text,
  add column category_id         uuid references store_categories(id) on delete set null,
  add column brand_id            uuid references store_brands(id) on delete set null,
  add column description         text,
  add column unit                product_unit not null default 'pcs',
  add column hsn_code            text,
  add column tax_inclusive       boolean not null default true,
  add column track_expiry        boolean not null default false,
  add column track_batch         boolean not null default false,
  add column allow_negative_stock boolean not null default false,
  add column max_discount        numeric(5,2) check (max_discount is null or max_discount between 0 and 100),
  add column trainer_commission  numeric(5,2) not null default 0 check (trainer_commission between 0 and 100),
  add column show_in_member_app  boolean not null default false,
  add column is_free_with_plan   boolean not null default false,
  add column status              store_product_status not null default 'active',
  add column avg_cost            numeric(12,4) not null default 0,
  add column created_by          uuid references users(id) on delete set null,
  add column updated_at          timestamptz not null default now(),
  add column deleted_at          timestamptz;

update products set selling_price = mrp where selling_price = 0;
update products set avg_cost = cost_price where avg_cost = 0;

alter table products
  add constraint products_prices_chk
    check (mrp >= 0 and selling_price >= 0 and cost_price >= 0 and gst_percent >= 0),
  add constraint products_reorder_chk check (reorder_level >= 0);

-- SKU / barcode are unique per gym among live rows (case-insensitive SKU).
create unique index products_gym_sku_uq
  on products (gym_id, lower(sku)) where sku is not null and deleted_at is null;
create unique index products_gym_barcode_uq
  on products (gym_id, barcode) where barcode is not null and deleted_at is null;
create index products_gym_cat_status_idx on products (gym_id, category_id, status) where deleted_at is null;
create index products_gym_brand_idx on products (gym_id, brand_id) where deleted_at is null;
create index products_name_trgm_idx on products using gin (name gin_trgm_ops);

-- Stock model:
--   simple product   -> products.stock is the source of truth cache
--   product with variants -> products.stock = SUM(product_variants.stock)
--   stock_batches.qty_available = SUM of live lots; products.stock is ALWAYS
--   changed in the same transaction as stock_movements (+ batch rows).
--   products.stock may go negative ONLY when allow_negative_stock = true.
--   stock_batches.qty_available never goes below 0.


-- ---------------------------------------------------------------------
-- 3. Variants & images
-- ---------------------------------------------------------------------
create table product_variants (
  id              uuid primary key default gen_random_uuid(),
  gym_id          uuid not null references gyms(id) on delete cascade,
  product_id      uuid not null references products(id) on delete cascade,
  name            text not null,                          -- "Chocolate 1kg"
  attributes_json jsonb not null default '{}'::jsonb,     -- {flavour,size,colour}
  sku             text,
  barcode         text,
  mrp             numeric(12,2) not null default 0,
  price           numeric(12,2) not null default 0,       -- selling price
  cost_price      numeric(12,2) not null default 0,
  avg_cost        numeric(12,4) not null default 0,
  stock           numeric(12,3) not null default 0,
  reorder_level   numeric(12,3) not null default 5,
  is_active       boolean not null default true,
  deleted_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (mrp >= 0 and price >= 0 and cost_price >= 0 and reorder_level >= 0)
);
create index product_variants_product_idx on product_variants (product_id) where deleted_at is null;
create unique index product_variants_sku_uq
  on product_variants (gym_id, lower(sku)) where sku is not null and deleted_at is null;
create unique index product_variants_barcode_uq
  on product_variants (gym_id, barcode) where barcode is not null and deleted_at is null;

create table product_images (
  id          uuid primary key default gen_random_uuid(),
  gym_id      uuid not null references gyms(id) on delete cascade,
  product_id  uuid not null references products(id) on delete cascade,
  url         text not null,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);
create index product_images_product_idx on product_images (product_id, sort_order);
-- max 5 images per product is enforced in the service layer.


-- ---------------------------------------------------------------------
-- 4. Suppliers  (ALTER existing `suppliers`)
-- ---------------------------------------------------------------------
alter table suppliers
  add column company            text,
  add column email              text,
  add column gstin              text,
  add column state_code         text,                       -- supplier place of supply (IGST vs CGST+SGST)
  add column address            text,
  add column payment_terms_days integer not null default 15 check (payment_terms_days >= 0),
  add column opening_balance    numeric(12,2) not null default 0,
  add column notes              text,
  add column is_active          boolean not null default true,
  add column created_by         uuid references users(id) on delete set null,
  add column updated_at         timestamptz not null default now(),
  add column deleted_at         timestamptz;
create index suppliers_gym_phone_idx on suppliers (gym_id, phone);
create index suppliers_gym_name_idx  on suppliers (gym_id, name) where deleted_at is null;


-- ---------------------------------------------------------------------
-- 5. Purchase orders
-- ---------------------------------------------------------------------
create table purchase_orders (
  id                  uuid primary key default gen_random_uuid(),
  gym_id              uuid not null references gyms(id) on delete cascade,
  branch_id           uuid references branches(id) on delete set null,
  po_no               text not null,
  supplier_id         uuid not null references suppliers(id) on delete restrict,
  status              purchase_order_status not null default 'draft',
  expected_date       date,
  subtotal            numeric(12,2) not null default 0,
  tax                 numeric(12,2) not null default 0,
  total               numeric(12,2) not null default 0,
  notes               text,
  terms               text,
  sent_at             timestamptz,
  created_by          uuid references users(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  deleted_at          timestamptz
);
create unique index purchase_orders_gym_no_uq on purchase_orders (gym_id, po_no);
create index purchase_orders_gym_status_idx on purchase_orders (gym_id, status, expected_date);
create index purchase_orders_supplier_idx   on purchase_orders (gym_id, supplier_id);

create table purchase_order_items (
  id                uuid primary key default gen_random_uuid(),
  gym_id            uuid not null references gyms(id) on delete cascade,
  purchase_order_id uuid not null references purchase_orders(id) on delete cascade,
  product_id        uuid not null references products(id) on delete restrict,
  variant_id        uuid references product_variants(id) on delete restrict,
  qty               numeric(12,3) not null check (qty > 0),
  rate              numeric(12,2) not null default 0 check (rate >= 0),
  gst_percent       numeric(5,2)  not null default 0,
  line_total        numeric(12,2) not null default 0,
  received_qty      numeric(12,3) not null default 0,     -- updated when goods arrive (partial receipts allowed)
  sort_order        integer not null default 0,
  check (received_qty >= 0 and received_qty <= qty)
);
create index purchase_order_items_po_idx on purchase_order_items (purchase_order_id);
create index purchase_order_items_product_idx on purchase_order_items (product_id);


-- ---------------------------------------------------------------------
-- 6. Purchases (goods received) + items
--    Old flat `purchases` (one row per product) becomes `purchases_legacy`.
-- ---------------------------------------------------------------------
alter table purchases rename to purchases_legacy;
alter index purchases_gym_idx rename to purchases_legacy_gym_idx;

create table purchases (
  id                    uuid primary key default gen_random_uuid(),
  gym_id                uuid not null references gyms(id) on delete cascade,
  branch_id             uuid references branches(id) on delete set null,
  purchase_no           text not null,                    -- GYM-P-2026-0001
  supplier_id           uuid not null references suppliers(id) on delete restrict,
  supplier_invoice_no   text,
  supplier_invoice_date date,
  purchase_date         date not null,
  purchase_order_id     uuid references purchase_orders(id) on delete set null,
  subtotal              numeric(12,2) not null default 0, -- sum of line taxable values (before bill discount)
  discount              numeric(12,2) not null default 0,
  taxable_value         numeric(12,2) not null default 0,
  cgst                  numeric(12,2) not null default 0,
  sgst                  numeric(12,2) not null default 0,
  igst                  numeric(12,2) not null default 0,
  tax_total             numeric(12,2) not null default 0,
  other_charges         numeric(12,2) not null default 0, -- transport / packing (added to landed cost)
  round_off             numeric(12,2) not null default 0,
  total                 numeric(12,2) not null default 0,
  paid                  numeric(12,2) not null default 0,
  due                   numeric(12,2) not null default 0,
  status                purchase_status not null default 'received',
  attachment_url        text,
  notes                 text,
  created_by            uuid references users(id) on delete set null,
  cancelled_at          timestamptz,
  cancelled_by          uuid references users(id) on delete set null,
  cancel_reason         text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  deleted_at            timestamptz,
  check (total >= 0 and paid >= 0 and due >= 0 and discount >= 0 and other_charges >= 0)
);
create unique index purchases_gym_no_uq on purchases (gym_id, purchase_no);
create unique index purchases_supplier_invoice_uq
  on purchases (gym_id, supplier_id, lower(supplier_invoice_no))
  where supplier_invoice_no is not null and deleted_at is null and status <> 'cancelled';
create index purchases_gym_date_idx     on purchases (gym_id, purchase_date desc);
create index purchases_gym_supplier_idx on purchases (gym_id, supplier_id);
create index purchases_gym_due_idx      on purchases (gym_id, due) where due > 0 and deleted_at is null;

create table purchase_items (
  id              uuid primary key default gen_random_uuid(),
  gym_id          uuid not null references gyms(id) on delete cascade,
  purchase_id     uuid not null references purchases(id) on delete cascade,
  product_id      uuid not null references products(id) on delete restrict,
  variant_id      uuid references product_variants(id) on delete restrict,
  qty             numeric(12,3) not null check (qty > 0),          -- billed qty
  free_qty        numeric(12,3) not null default 0 check (free_qty >= 0), -- supplier scheme 10+1
  rate            numeric(12,2) not null check (rate >= 0),        -- cost per unit, tax-exclusive
  discount_amount numeric(12,2) not null default 0,
  gst_percent     numeric(5,2)  not null default 0,
  taxable_value   numeric(12,2) not null default 0,
  cgst            numeric(12,2) not null default 0,
  sgst            numeric(12,2) not null default 0,
  igst            numeric(12,2) not null default 0,
  line_total      numeric(12,2) not null default 0,
  mrp             numeric(12,2),
  selling_price   numeric(12,2),                                   -- optional price update on receive
  batch_no        text,
  expiry_date     date,
  sort_order      integer not null default 0
);
create index purchase_items_purchase_idx on purchase_items (purchase_id);
create index purchase_items_product_idx  on purchase_items (gym_id, product_id);
create index purchase_items_expiry_idx   on purchase_items (gym_id, expiry_date) where expiry_date is not null;

-- Migrate legacy rows 1:1 (header keeps the legacy id so items can join).
insert into purchases (id, gym_id, supplier_id, purchase_no, supplier_invoice_no,
                       supplier_invoice_date, purchase_date, subtotal, taxable_value,
                       total, paid, due, status, created_at, updated_at)
select id, gym_id, supplier_id,
       'GYM-P-LEGACY-' || left(id::text, 8), 'LEGACY', purchase_date, purchase_date,
       round(cost * qty, 2), round(cost * qty, 2), round(cost * qty, 2), 0, round(cost * qty, 2),
       'received', created_at, created_at
from purchases_legacy
where supplier_id is not null;

insert into purchase_items (gym_id, purchase_id, product_id, qty, rate, taxable_value, line_total)
select gym_id, id, product_id, qty, cost, round(cost * qty, 2), round(cost * qty, 2)
from purchases_legacy
where supplier_id is not null and product_id is not null;

comment on table purchases_legacy is
  'Old flat purchases (0002). Migrated into purchases/purchase_items; drop after verification.';


-- ---------------------------------------------------------------------
-- 7. Stock batches (lots) — FEFO source of truth
-- ---------------------------------------------------------------------
create table stock_batches (
  id               uuid primary key default gen_random_uuid(),
  gym_id           uuid not null references gyms(id) on delete cascade,
  branch_id        uuid references branches(id) on delete set null,
  product_id       uuid not null references products(id) on delete restrict,
  variant_id       uuid references product_variants(id) on delete restrict,
  batch_no         text,                              -- NULL for non-batch products (single default lot)
  expiry_date      date,                              -- NULL = no expiry (non-supplement)
  qty_in           numeric(12,3) not null default 0 check (qty_in >= 0),
  qty_available    numeric(12,3) not null default 0 check (qty_available >= 0),
  cost_price       numeric(12,2) not null default 0 check (cost_price >= 0), -- landed cost / unit
  mrp              numeric(12,2),
  purchase_item_id uuid references purchase_items(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
-- FEFO pick order: earliest expiry first, no-expiry lots last.
create index stock_batches_fefo_idx
  on stock_batches (gym_id, product_id, variant_id, expiry_date nulls last)
  where qty_available > 0;
create index stock_batches_batch_no_idx on stock_batches (gym_id, product_id, batch_no);
create index stock_batches_expiry_idx   on stock_batches (gym_id, expiry_date) where qty_available > 0 and expiry_date is not null;
create index stock_batches_purchase_item_idx on stock_batches (purchase_item_id) where purchase_item_id is not null;
-- no UNIQUE(batch_no): the same batch code can arrive with different expiry/cost.
-- Expired lot rule: a lot is sellable only when expiry_date IS NULL OR expiry_date >= (today IST).


-- ---------------------------------------------------------------------
-- 8. Stock movements (append-only ledger)
-- ---------------------------------------------------------------------
create table stock_movements (
  id              uuid primary key default gen_random_uuid(),
  gym_id          uuid not null references gyms(id) on delete cascade,
  branch_id       uuid references branches(id) on delete set null,
  product_id      uuid not null references products(id) on delete restrict,
  variant_id      uuid references product_variants(id) on delete restrict,
  batch_id        uuid references stock_batches(id) on delete restrict,
  type            stock_movement_type not null,
  qty_in          numeric(12,3) not null default 0 check (qty_in >= 0),
  qty_out         numeric(12,3) not null default 0 check (qty_out >= 0),
  balance_after   numeric(12,3) not null,             -- product(+variant) running balance snapshot
  unit_cost       numeric(12,2),                      -- batch cost for out-movements (COGS)
  reference_type  text,                               -- sale | purchase | sale_return | purchase_return | stock_adjustment | stock_count | opening
  reference_id    uuid,
  reason          text,
  note            text,
  created_by      uuid references users(id) on delete set null,
  created_at      timestamptz not null default now(),
  check ((qty_in > 0) <> (qty_out > 0))              -- exactly one direction
);
create index stock_movements_product_idx on stock_movements (gym_id, product_id, created_at desc);
create index stock_movements_batch_idx   on stock_movements (batch_id);
create index stock_movements_ref_idx     on stock_movements (gym_id, reference_type, reference_id);
-- The app role should have only INSERT/SELECT on this table (no UPDATE/DELETE).


-- ---------------------------------------------------------------------
-- 9. Stock adjustments (document + approval) and physical counts
-- ---------------------------------------------------------------------
create table stock_adjustments (
  id            uuid primary key default gen_random_uuid(),
  gym_id        uuid not null references gyms(id) on delete cascade,
  branch_id     uuid references branches(id) on delete set null,
  adjustment_no text not null,                        -- GYM-ADJ-2026-0001
  reason        stock_adjustment_reason not null,
  note          text,
  status        stock_adjustment_status not null default 'approved',
  approved_by   uuid references users(id) on delete set null,
  approved_at   timestamptz,
  created_by    uuid references users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);
create unique index stock_adjustments_gym_no_uq on stock_adjustments (gym_id, adjustment_no);
create index stock_adjustments_gym_status_idx on stock_adjustments (gym_id, status, created_at desc);

create table stock_adjustment_items (
  id            uuid primary key default gen_random_uuid(),
  gym_id        uuid not null references gyms(id) on delete cascade,
  adjustment_id uuid not null references stock_adjustments(id) on delete cascade,
  product_id    uuid not null references products(id) on delete restrict,
  variant_id    uuid references product_variants(id) on delete restrict,
  batch_id      uuid references stock_batches(id) on delete restrict,
  qty_change    numeric(12,3) not null check (qty_change <> 0),   -- negative = decrease
  note          text
);
create index stock_adjustment_items_adj_idx on stock_adjustment_items (adjustment_id);
create index stock_adjustment_items_product_idx on stock_adjustment_items (gym_id, product_id);
-- status = 'pending' until approved (only when amount/qty exceeds the approval threshold):
-- stock & movements are written ONLY on approval, inside the same transaction.


create table stock_counts (
  id             uuid primary key default gen_random_uuid(),
  gym_id         uuid not null references gyms(id) on delete cascade,
  branch_id      uuid references branches(id) on delete set null,
  count_no       text not null,                       -- GYM-CNT-2026-0001
  status         stock_count_status not null default 'counting',
  note           text,
  started_by     uuid references users(id) on delete set null,
  approved_by    uuid references users(id) on delete set null,
  approved_at    timestamptz,
  adjustment_id  uuid references stock_adjustments(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create unique index stock_counts_gym_no_uq on stock_counts (gym_id, count_no);

create table stock_count_items (
  id           uuid primary key default gen_random_uuid(),
  gym_id       uuid not null references gyms(id) on delete cascade,
  count_id     uuid not null references stock_counts(id) on delete cascade,
  product_id   uuid not null references products(id) on delete restrict,
  variant_id   uuid references product_variants(id) on delete restrict,
  batch_id     uuid references stock_batches(id) on delete restrict,
  system_qty   numeric(12,3) not null default 0,
  counted_qty  numeric(12,3) check (counted_qty is null or counted_qty >= 0),
  difference   numeric(12,3) generated always as (coalesce(counted_qty, 0) - system_qty) stored
);
create unique index stock_count_items_uq on stock_count_items (
  count_id, product_id,
  coalesce(variant_id, '00000000-0000-0000-0000-000000000000'::uuid),
  coalesce(batch_id,   '00000000-0000-0000-0000-000000000000'::uuid)
);
-- On approve: create a stock_adjustments row (reason = count_mismatch), one
-- stock_adjustment_items line per non-zero difference, then movements.


-- ---------------------------------------------------------------------
-- 10. Store customers (members reused, walk-ins added)
-- ---------------------------------------------------------------------
create table store_customers (
  id           uuid primary key default gen_random_uuid(),
  gym_id       uuid not null references gyms(id) on delete cascade,
  member_id    uuid unique references members(id) on delete set null,   -- set = member, linked to existing member
  customer_type store_customer_type not null default 'walk_in',
  name         text,
  phone        text,
  email        text,
  credit_limit numeric(12,2) not null default 0 check (credit_limit >= 0),
  credit_days  integer not null default 0 check (credit_days between 0 and 180), -- due_date = sale date + credit_days
  notes        text,
  created_by   uuid references users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz,
  check (customer_type <> 'member' or member_id is not null)
);
create index store_customers_gym_name_idx on store_customers (gym_id, lower(name));
create unique index store_customers_phone_uq
  on store_customers (gym_id, phone) where phone is not null and deleted_at is null;
create index store_customers_member_idx on store_customers (member_id) where member_id is not null;
-- A store_customers row with member_id is auto-created the first time a member
-- buys from the store (or lazily in the POS customer picker).
-- Outstanding store due for a customer =
--   SUM(sales.due) WHERE status IN ('due','partial')  (cancelled excluded)
-- Credit check at checkout: (outstanding + new due) <= credit_limit.


-- ---------------------------------------------------------------------
-- 11. Sales (POS invoices)  — ALTER existing `sales` from 0002
-- ---------------------------------------------------------------------
-- existing `sales.mode` column is backfilled into sale_payments then dropped.
alter table sales
  add column branch_id             uuid references branches(id) on delete set null,
  add column invoice_no            text,
  add column customer_id           uuid references store_customers(id) on delete restrict,
  add column invoice_id            uuid references invoices(id) on delete set null, -- combined bill link (membership invoice)
  add column subtotal              numeric(12,2) not null default 0,   -- gross before line + bill discount (tax-exclusive)
  add column discount              numeric(12,2) not null default 0,   -- bill-level discount (line discounts live on sale_items)
  add column taxable_value         numeric(12,2) not null default 0,
  add column cgst                  numeric(12,2) not null default 0,
  add column sgst                  numeric(12,2) not null default 0,
  add column igst                  numeric(12,2) not null default 0,
  add column tax                   numeric(12,2) not null default 0,
  add column round_off             numeric(12,2) not null default 0,
  add column paid                  numeric(12,2) not null default 0,
  add column due                   numeric(12,2) not null default 0,
  add column due_date              date,
  add column status                store_sale_status not null default 'paid',
  add column notes                 text,
  add column client_uuid           uuid,                               -- idempotency key for offline POS sync
  add column discount_approved_by  uuid references users(id) on delete set null,
  add column discount_reason       text,
  add column cancelled_at          timestamptz,
  add column cancelled_by          uuid references users(id) on delete set null,
  add column cancel_reason         text,
  add column updated_at            timestamptz not null default now();

update sales set invoice_no = 'GYM-S-LEGACY-' || left(id::text, 8) where invoice_no is null;
update sales set subtotal = total, taxable_value = total, paid = total, due = 0, status = 'paid'
  where subtotal = 0 and total > 0;

alter table sales
  alter column invoice_no set not null,
  add constraint sales_amounts_chk check (total >= 0 and paid >= 0 and due >= 0 and discount >= 0);

create unique index sales_gym_invoice_uq on sales (gym_id, invoice_no);
create unique index sales_client_uuid_uq  on sales (gym_id, client_uuid) where client_uuid is not null;
create index sales_gym_created_idx  on sales (gym_id, created_at desc);
create index sales_gym_customer_idx on sales (gym_id, customer_id);
create index sales_gym_due_idx      on sales (gym_id, status, due_date) where due > 0;
create index sales_invoice_link_idx on sales (invoice_id) where invoice_id is not null;
create index sales_created_by_idx   on sales (gym_id, created_by, created_at desc);   -- staff-wise sales & commission
-- staff_id in the plan == sales.created_by (users.id). Join staff on staff.user_id for preset/limit.
-- commission snapshot is per sale_item (see below), so later product edits never rewrite history.

-- One store_customer row per member that already has legacy sales.
insert into store_customers (gym_id, member_id, customer_type, name, phone)
select distinct m.gym_id, m.id, 'member', coalesce(u.name, 'Member'), u.phone
from sales s
join members m on m.id = s.member_id
left join users u on u.id = m.user_id
where s.member_id is not null
on conflict (member_id) do nothing;

update sales s
set customer_id = sc.id
from store_customers sc
where sc.member_id = s.member_id and s.customer_id is null;


-- ---------------------------------------------------------------------
-- 12. Sale items — ALTER existing `sale_items`
-- ---------------------------------------------------------------------
alter table sale_items
  alter column qty type numeric(12,3) using qty::numeric(12,3),
  add column variant_id          uuid references product_variants(id) on delete restrict,
  add column product_name        text,                      -- snapshot for reprint
  add column sku                 text,
  add column hsn_code            text,
  add column mrp                 numeric(12,2),
  add column discount_amount     numeric(12,2) not null default 0,    -- line discount (₹, after any % on the line)
  add column gst_percent         numeric(5,2)  not null default 0,
  add column tax_inclusive       boolean not null default true,
  add column taxable_value       numeric(12,2) not null default 0,    -- (qty*price - discount) net of tax
  add column cgst                numeric(12,2) not null default 0,
  add column sgst                numeric(12,2) not null default 0,
  add column igst                numeric(12,2) not null default 0,
  add column line_total          numeric(12,2) not null default 0,    -- taxable + tax (payable for line)
  add column cost_price          numeric(12,2) not null default 0,    -- COGS snapshot (weighted batch cost)
  add column commission_percent  numeric(5,2)  not null default 0,    -- snapshot of product trainer_commission
  add column commission_amount   numeric(12,2) not null default 0,    -- taxable_value * % / 100
  add column is_free             boolean not null default false,      -- free-with-plan / promo item
  add column free_reason         text,                                -- e.g. "12M plan free shaker"
  add column returned_qty        numeric(12,3) not null default 0,
  add column sort_order          integer not null default 0;

update sale_items si
set product_name = p.name, sku = p.sku, mrp = p.mrp, cost_price = p.cost_price,
    gst_percent = p.gst_percent, line_total = round(si.qty * si.price, 2),
    taxable_value = round(si.qty * si.price, 2)
from products p
where p.id = si.product_id and si.product_name is null;

alter table sale_items
  add constraint sale_items_qty_chk check (qty > 0 and returned_qty >= 0 and returned_qty <= qty),
  add constraint sale_items_amounts_chk check (price >= 0 and discount_amount >= 0 and line_total >= 0);

-- hard-deleting a product must never delete sales history.
-- Verify the auto-generated name first (\d sale_items); Drizzle's default is
-- sale_items_product_id_products_id_fk. If it differs, drop that one instead.
alter table sale_items drop constraint if exists sale_items_product_id_products_id_fk;
alter table sale_items
  add constraint sale_items_product_fk foreign key (product_id) references products(id) on delete restrict;

create index sale_items_sale_idx    on sale_items (sale_id);
create index sale_items_product_idx on sale_items (product_id);
create index sale_items_variant_idx on sale_items (variant_id) where variant_id is not null;


-- ---------------------------------------------------------------------
-- 13. Sale → batch allocation (FEFO can split ONE cart line over N batches)
-- ---------------------------------------------------------------------
create table sale_item_batches (
  id           uuid primary key default gen_random_uuid(),
  gym_id       uuid not null references gyms(id) on delete cascade,
  sale_id      uuid not null references sales(id) on delete cascade,
  sale_item_id uuid not null references sale_items(id) on delete cascade,
  batch_id     uuid not null references stock_batches(id) on delete restrict,
  qty          numeric(12,3) not null check (qty > 0),
  unit_cost    numeric(12,2) not null default 0,            -- batch landed cost at the time of sale
  returned_qty numeric(12,3) not null default 0 check (returned_qty >= 0),
  created_at   timestamptz not null default now(),
  check (returned_qty <= qty)
);
create index sale_item_batches_item_idx on sale_item_batches (sale_item_id);
create index sale_item_batches_sale_idx on sale_item_batches (sale_id);
create index sale_item_batches_batch_idx on sale_item_batches (batch_id);
-- Profit for a line = SUM(qty * (net unit price ex-tax - unit_cost)) across its batch rows.


-- ---------------------------------------------------------------------
-- 14. Sale returns, return items, credit notes
-- ---------------------------------------------------------------------
create table sale_returns (
  id             uuid primary key default gen_random_uuid(),
  gym_id         uuid not null references gyms(id) on delete cascade,
  return_no      text not null,                       -- GYM-R-2026-0001
  sale_id        uuid not null references sales(id) on delete restrict,
  customer_id    uuid references store_customers(id) on delete set null,
  reason         text,
  refund_mode    store_refund_mode not null,
  subtotal       numeric(12,2) not null default 0,    -- taxable value being reversed
  cgst           numeric(12,2) not null default 0,
  sgst           numeric(12,2) not null default 0,
  igst           numeric(12,2) not null default 0,
  tax            numeric(12,2) not null default 0,
  total          numeric(12,2) not null default 0,    -- gross refund value (incl. tax)
  refund_amount  numeric(12,2) not null default 0,    -- actually refunded via cash/upi/card/netbanking
  restore_due    numeric(12,2) not null default 0,    -- portion that just reduces the unpaid due on this sale
  credit_note_id uuid,                                -- FK added after store_credit_notes
  status         text not null default 'completed' check (status in ('completed', 'cancelled')),
  processed_by   uuid references users(id) on delete set null,
  created_at     timestamptz not null default now(),
  cancelled_at   timestamptz,
  cancelled_by   uuid references users(id) on delete set null,
  cancel_reason  text,
  check (total >= 0 and refund_amount >= 0 and restore_due >= 0)
);
create unique index sale_returns_gym_no_uq on sale_returns (gym_id, return_no);
create index sale_returns_sale_idx       on sale_returns (sale_id);
create index sale_returns_gym_created_idx on sale_returns (gym_id, created_at desc);

create table sale_return_items (
  id            uuid primary key default gen_random_uuid(),
  gym_id        uuid not null references gyms(id) on delete cascade,
  return_id     uuid not null references sale_returns(id) on delete cascade,
  sale_item_id  uuid not null references sale_items(id) on delete restrict,
  product_id    uuid not null references products(id) on delete restrict,
  variant_id    uuid references product_variants(id) on delete restrict,
  batch_id      uuid references stock_batches(id) on delete restrict, -- target batch for restock (from sale_item_batches)
  qty           numeric(12,3) not null check (qty > 0),
  restock_qty   numeric(12,3) not null default 0 check (restock_qty >= 0),
  damaged_qty   numeric(12,3) not null default 0 check (damaged_qty >= 0),
  taxable_value numeric(12,2) not null default 0,
  cgst          numeric(12,2) not null default 0,
  sgst          numeric(12,2) not null default 0,
  igst          numeric(12,2) not null default 0,
  line_refund   numeric(12,2) not null default 0,
  reason        store_return_reason not null default 'other',
  check (restock_qty + damaged_qty = qty),
  check (batch_id is not null or restock_qty = 0)
);
create index sale_return_items_return_idx    on sale_return_items (return_id);
create index sale_return_items_sale_item_idx on sale_return_items (sale_item_id);
-- One sale_item can appear in multiple return events (partial returns) or
-- multiple rows in the same return when restocked across different batches.
-- Remaining returnable qty per sale_item = qty - returned_qty.

create table store_credit_notes (
  id              uuid primary key default gen_random_uuid(),
  gym_id          uuid not null references gyms(id) on delete cascade,
  credit_note_no  text not null,                      -- GYM-CN-2026-0001
  customer_id     uuid not null references store_customers(id) on delete restrict,
  return_id       uuid references sale_returns(id) on delete set null,
  amount          numeric(12,2) not null check (amount > 0),
  used_amount     numeric(12,2) not null default 0 check (used_amount >= 0),
  balance         numeric(12,2) generated always as (amount - used_amount) stored,
  expires_at      date,                               -- NULL = never expires
  note            text,
  created_by      uuid references users(id) on delete set null,
  cancelled_at    timestamptz,
  cancelled_by    uuid references users(id) on delete set null,
  created_at      timestamptz not null default now(),
  check (used_amount <= amount)
);
create unique index store_credit_notes_gym_no_uq on store_credit_notes (gym_id, credit_note_no);
create index store_credit_notes_customer_idx on store_credit_notes (gym_id, customer_id) where cancelled_at is null;
create index store_credit_notes_usable_idx   on store_credit_notes (gym_id, customer_id, expires_at)
  where cancelled_at is null;

alter table sale_returns
  add constraint sale_returns_credit_note_fk
  foreign key (credit_note_id) references store_credit_notes(id) on delete set null;


-- ---------------------------------------------------------------------
-- 15. Sale payments (at-sale, due collection, credit-note redemption)
-- ---------------------------------------------------------------------
create table sale_payments (
  id             uuid primary key default gen_random_uuid(),
  gym_id         uuid not null references gyms(id) on delete cascade,
  sale_id        uuid not null references sales(id) on delete restrict,
  mode           store_payment_mode not null,
  amount         numeric(12,2) not null check (amount > 0),
  reference      text,                                -- UPI txn id / card auth code / cheque no
  credit_note_id uuid references store_credit_notes(id) on delete restrict,
  received_by    uuid references users(id) on delete set null,
  paid_at        timestamptz not null default now(),
  reversed_at    timestamptz,                         -- refund / cancel reversal marker
  reversal_of    uuid references sale_payments(id) on delete set null,
  created_at     timestamptz not null default now(),
  check ((mode = 'store_credit') = (credit_note_id is not null))
);
create index sale_payments_sale_idx       on sale_payments (sale_id, paid_at);
create index sale_payments_gym_paid_idx   on sale_payments (gym_id, paid_at);
create index sale_payments_credit_note_idx on sale_payments (credit_note_id) where credit_note_id is not null;

-- Backfill legacy single-mode sales before dropping sales.mode.
insert into sale_payments (gym_id, sale_id, mode, amount, paid_at, received_by)
select s.gym_id, s.id, (s.mode::text)::store_payment_mode, s.total, s.created_at, s.created_by
from sales s
where s.total > 0
  and s.mode::text in ('cash', 'upi', 'card', 'netbanking', 'cheque', 'online');

alter table sales drop column mode;
-- Collection rule: every payment inserts a sale_payments row and updates
-- sales.paid / sales.due / sales.status in the same transaction.
-- A lump-sum collection across several invoices = several sale_payments rows
-- (one per invoice), allocated oldest-first.
-- Refunds are represented on sale_returns (refund_amount, refund_mode) and,
-- when cash/UPI is paid back, optionally mirrored as a negative marker row
-- (reversal_of) — reports must exclude reversed rows when summing collections.


-- ---------------------------------------------------------------------
-- 16. Held bills
-- ---------------------------------------------------------------------
create table held_bills (
  id          uuid primary key default gen_random_uuid(),
  gym_id      uuid not null references gyms(id) on delete cascade,
  staff_id    uuid not null references users(id) on delete cascade,
  label       text,                                   -- "Rahul – 2 items"
  customer_id uuid references store_customers(id) on delete set null,
  cart_json   jsonb not null,
  note        text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index held_bills_gym_staff_idx on held_bills (gym_id, staff_id, created_at desc);
-- cart_json stores the full cart snapshot (items, customer, discounts) so a
-- resumed bill revalidates stock/prices against live data before paying.


-- ---------------------------------------------------------------------
-- 17. Supplier payments + allocations (one payment -> many invoices)
-- ---------------------------------------------------------------------
create table supplier_payments (
  id                 uuid primary key default gen_random_uuid(),
  gym_id             uuid not null references gyms(id) on delete cascade,
  payment_no         text not null,                   -- GYM-SP-2026-0001
  supplier_id        uuid not null references suppliers(id) on delete restrict,
  amount             numeric(12,2) not null check (amount > 0),
  unallocated_amount numeric(12,2) not null default 0 check (unallocated_amount >= 0), -- advance / on-account
  mode               payment_mode not null,
  paid_on            date not null,
  reference          text,
  note               text,
  created_by         uuid references users(id) on delete set null,
  created_at         timestamptz not null default now(),
  deleted_at         timestamptz,
  check (unallocated_amount <= amount)
);
create unique index supplier_payments_gym_no_uq on supplier_payments (gym_id, payment_no);
create index supplier_payments_supplier_idx on supplier_payments (gym_id, supplier_id, paid_on desc);

create table supplier_payment_allocations (
  id          uuid primary key default gen_random_uuid(),
  gym_id      uuid not null references gyms(id) on delete cascade,
  payment_id  uuid not null references supplier_payments(id) on delete cascade,
  purchase_id uuid not null references purchases(id) on delete restrict,
  amount      numeric(12,2) not null check (amount > 0),
  created_at  timestamptz not null default now()
);
create index supplier_payment_alloc_payment_idx  on supplier_payment_allocations (payment_id);
create index supplier_payment_alloc_purchase_idx on supplier_payment_allocations (purchase_id);
-- Inserting/deleting an allocation updates purchases.paid / due in the same
-- transaction. Supplier payable = SUM(purchases.due) - SUM(unallocated advances)
-- - supplier opening_balance (if positive = payable).


-- ---------------------------------------------------------------------
-- 18. Purchase (supplier) returns
-- ---------------------------------------------------------------------
create table purchase_returns (
  id           uuid primary key default gen_random_uuid(),
  gym_id       uuid not null references gyms(id) on delete cascade,
  return_no    text not null,                         -- GYM-PR-2026-0001
  purchase_id  uuid not null references purchases(id) on delete restrict,
  supplier_id  uuid not null references suppliers(id) on delete restrict,
  return_date  date not null,
  reason       text,
  subtotal     numeric(12,2) not null default 0,
  tax          numeric(12,2) not null default 0,
  total        numeric(12,2) not null default 0,
  settlement   text not null default 'adjust_payable' check (settlement in ('adjust_payable', 'refund', 'credit_note')),
  note         text,
  status       text not null default 'completed' check (status in ('completed', 'cancelled')),
  created_by   uuid references users(id) on delete set null,
  created_at   timestamptz not null default now(),
  cancelled_at timestamptz,
  cancelled_by uuid references users(id) on delete set null
);
create unique index purchase_returns_gym_no_uq on purchase_returns (gym_id, return_no);
create index purchase_returns_purchase_idx on purchase_returns (purchase_id);
create index purchase_returns_supplier_idx on purchase_returns (gym_id, supplier_id, return_date desc);

create table purchase_return_items (
  id                 uuid primary key default gen_random_uuid(),
  gym_id             uuid not null references gyms(id) on delete cascade,
  purchase_return_id uuid not null references purchase_returns(id) on delete cascade,
  purchase_item_id   uuid not null references purchase_items(id) on delete restrict,
  product_id         uuid not null references products(id) on delete restrict,
  variant_id         uuid references product_variants(id) on delete restrict,
  batch_id           uuid references stock_batches(id) on delete restrict,
  qty                numeric(12,3) not null check (qty > 0),
  rate               numeric(12,2) not null default 0,
  gst_percent        numeric(5,2)  not null default 0,
  line_total         numeric(12,2) not null default 0
);
create index purchase_return_items_ret_idx on purchase_return_items (purchase_return_id);
create index purchase_return_items_pi_idx  on purchase_return_items (purchase_item_id);


-- ---------------------------------------------------------------------
-- 19. Expenses scope + staff store fields
-- ---------------------------------------------------------------------
alter table expenses
  add column scope text not null default 'gym' check (scope in ('gym', 'store', 'general')),
  add column deleted_at timestamptz;
create index expenses_gym_scope_date_idx on expenses (gym_id, scope, date);

alter table staff
  add column store_discount_limit         numeric(5,2) not null default 0 check (store_discount_limit between 0 and 100),
  add column approval_pin_hash            text,                    -- scrypt hash for manager-PIN approvals
  add column approval_pin_failed_attempts integer not null default 0,
  add column approval_pin_locked_until    timestamptz;

update staff set store_discount_limit = case preset_role
  when 'manager'      then 20
  when 'receptionist' then 5
  else 0
end;
-- Owner always has 100 (role check), the column applies to staff. Owner can
-- override per staff. Store permission keys are stored in the existing
-- staff.permissions_json array (no SQL change needed; see 05-plan-gaps).


-- ---------------------------------------------------------------------
-- 20. Store settings (key/value, jsonb)
-- ---------------------------------------------------------------------
create table store_settings (
  gym_id     uuid not null references gyms(id) on delete cascade,
  key        text not null,
  value      jsonb not null,
  updated_by uuid references users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (gym_id, key)
);
-- Keys (defaults applied in lib/os/store/settings.ts when a key is absent):
--   business : store.name, store.logo_url, store.phone, store.address, store.gstin, store.state_code
--   invoice  : invoice.prefix_sale ("GYM-S"), invoice.prefix_purchase ("GYM-P"), invoice.footer,
--              invoice.terms, invoice.template ('thermal_58'|'thermal_80'|'a4'), invoice.logo_on,
--              invoice.auto_print, invoice.show_hsn, invoice.round_off
--   tax      : tax.enabled (false for composition / non-GST), tax.default_percent, tax.inclusive_default,
--              tax.composition_note
--   inventory: inventory.default_reorder_level (5), inventory.allow_negative_stock (false),
--              inventory.expiry_alert_days ([30,60,90]), inventory.cost_method ('last'|'weighted_avg'),
--              inventory.large_adjustment_qty (approval threshold), inventory.low_stock_alert
--   payments : payments.modes {cash,upi,card,netbanking,cheque,online,store_credit},
--              payments.upi_id, payments.upi_qr_url
--   discount : discount.max_by_role {owner:100, manager:20, receptionist:5, trainer:0}
--   notify   : notify.low_stock, notify.expiry, notify.due_reminder, notify.channels (["in_app","whatsapp"])
--   loyalty  : loyalty.enabled (false), loyalty.points_per_rupee (0), loyalty.redeem_rule


-- ---------------------------------------------------------------------
-- 21. Document numbers — atomic, per gym / doc type / financial year
-- ---------------------------------------------------------------------
create table store_document_sequences (
  gym_id   uuid not null references gyms(id) on delete cascade,
  doc_type text not null,
  fy       text not null,                            -- '2026-27'
  last_no  integer not null default 0,
  primary key (gym_id, doc_type, fy)
);

create or replace function store_next_doc_no(p_gym_id uuid, p_doc_type text, p_prefix text default null)
returns text
language plpgsql
as $$
declare
  v_now      timestamp := now() at time zone 'Asia/Kolkata';
  v_fy_start int;
  v_fy       text;
  v_prefix   text;
  v_no       int;
begin
  v_fy_start := case when extract(month from v_now) >= 4
                     then extract(year from v_now)::int
                     else extract(year from v_now)::int - 1 end;
  v_fy := v_fy_start::text || '-' || right((v_fy_start + 1)::text, 2);

  v_prefix := coalesce(nullif(btrim(p_prefix), ''), case p_doc_type
    when 'sale'             then 'GYM-S'
    when 'purchase'         then 'GYM-P'
    when 'purchase_order'   then 'GYM-PO'
    when 'purchase_return'  then 'GYM-PR'
    when 'sale_return'      then 'GYM-R'
    when 'credit_note'      then 'GYM-CN'
    when 'stock_adjustment' then 'GYM-ADJ'
    when 'stock_count'      then 'GYM-CNT'
    when 'supplier_payment' then 'GYM-SP'
    else 'GYM-DOC' end);

  insert into store_document_sequences (gym_id, doc_type, fy, last_no)
  values (p_gym_id, p_doc_type, v_fy, 1)
  on conflict (gym_id, doc_type, fy)
  do update set last_no = store_document_sequences.last_no + 1
  returning last_no into v_no;

  return v_prefix || '-' || v_fy_start::text || '-' || lpad(v_no::text, 4, '0');
end;
$$;
-- Usage inside withTenant():  select store_next_doc_no($gym_id, 'sale');  -> 'GYM-S-2026-0001'
-- Numbers are never reused (even if an invoice is cancelled), and the
-- ON CONFLICT ... UPDATE row lock makes this race-free across counters.
-- Example: 12-month membership invoice GYM-2026-0042 + store invoice GYM-S-2026-0001.


-- ---------------------------------------------------------------------
-- 22. Plan free products & loyalty (Phase 3 hooks)
-- ---------------------------------------------------------------------
create table plan_free_products (
  id         uuid primary key default gen_random_uuid(),
  gym_id     uuid not null references gyms(id) on delete cascade,
  plan_id    uuid not null references membership_plans(id) on delete cascade,
  product_id uuid not null references products(id) on delete restrict,
  variant_id uuid references product_variants(id) on delete restrict,
  qty        numeric(12,3) not null default 1 check (qty > 0),
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index plan_free_products_uq on plan_free_products (
  plan_id, product_id, coalesce(variant_id, '00000000-0000-0000-0000-000000000000'::uuid)
);
-- On combined billing: when a membership plan with a free product is sold,
-- the POS adds the mapped product as a ₹0 sale_item (is_free = true,
-- free_reason) — stock still moves out via FEFO, line cost is tracked for
-- the freebie expense/profit report.

create table store_loyalty_ledger (
  id          uuid primary key default gen_random_uuid(),
  gym_id      uuid not null references gyms(id) on delete cascade,
  customer_id uuid not null references store_customers(id) on delete cascade,
  sale_id     uuid references sales(id) on delete set null,
  type        text not null check (type in ('earn', 'redeem', 'adjust', 'expire')),
  points      integer not null check (points <> 0),   -- + earn, - redeem
  note        text,
  created_by  uuid references users(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index store_loyalty_ledger_customer_idx on store_loyalty_ledger (gym_id, customer_id, created_at desc);
-- Balance = SUM(points) per customer (ledger only, never edit a balance column).


commit;

-- =====================================================================
-- 23. RLS — NOT part of this migration. Copy the block below into
--     lib/db/rls.sql (after the existing policies) and run `npm run db:rls`.
--     It must run AFTER the migration because app_gym_id() is defined in
--     rls.sql. Existing tables sales / sale_items keep their policies.
-- =====================================================================
/*
do $$
declare t text;
begin
  foreach t in array array[
    'store_categories', 'store_brands', 'product_variants', 'product_images',
    'purchase_orders', 'purchase_order_items', 'purchases', 'purchase_items',
    'stock_batches', 'stock_movements', 'stock_adjustments', 'stock_adjustment_items',
    'stock_counts', 'stock_count_items', 'store_customers', 'sale_item_batches',
    'sale_payments', 'held_bills', 'sale_returns', 'sale_return_items', 'store_credit_notes',
    'supplier_payments', 'supplier_payment_allocations', 'purchase_returns', 'purchase_return_items',
    'store_settings', 'store_document_sequences', 'plan_free_products', 'store_loyalty_ledger'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_tenant', t);
    execute format(
      'create policy %I on %I using (gym_id = app_gym_id()) with check (gym_id = app_gym_id())',
      t || '_tenant', t
    );
  end loop;
end $$;

-- Append-only ledger hardening (optional): revoke update, delete on stock_movements from app_role;
*/
-- Note: purchases_legacy keeps the old `purchases_tenant` policy (policies
-- follow the renamed table), so it stays tenant-isolated until dropped.

-- =====================================================================
-- Rollback notes
-- =====================================================================
-- 1. This migration is forward-only for the ALTERed core tables (sales,
--    sale_items, products). Take a DB snapshot (or run on a branch DB) first.
-- 2. purchases_legacy is intentionally kept. After verifying totals:
--      drop table purchases_legacy;
-- 3. After applying: regenerate lib/db/migrations/meta/_journal.json via
--    `npm run db:generate` on the updated lib/db/schema.ts, then `npm run db:setup`.
-- =====================================================================

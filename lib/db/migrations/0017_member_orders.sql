-- Member store online orders (Products + My Orders flow).
-- Orders reserve stock until payment is verified, then become a real store sale.

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  order_no text not null,
  member_id uuid not null references members(id) on delete cascade,
  status text not null default 'payment_pending',
  payment_status text not null default 'pending',
  fulfillment_type text not null default 'pickup',
  subtotal numeric(12,2) not null default 0,
  discount numeric(12,2) not null default 0,
  tax numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  amount_paid numeric(12,2) not null default 0,
  pickup_code text,
  note text,
  admin_note text,
  rejection_reason text,
  reserved_until timestamptz,
  confirmed_by uuid references users(id) on delete set null,
  confirmed_at timestamptz,
  ready_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  sale_id uuid references sales(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gym_id, order_no)
);
create index if not exists orders_gym_member_idx on orders (gym_id, member_id, created_at desc);
create index if not exists orders_gym_status_idx on orders (gym_id, status, created_at desc);
create index if not exists orders_reserved_idx on orders (gym_id, reserved_until) where status in ('payment_pending','need_correction');

create table if not exists order_items (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  order_id uuid not null references orders(id) on delete cascade,
  product_id uuid not null references products(id) on delete restrict,
  variant_id uuid references product_variants(id) on delete set null,
  name_snapshot text not null,
  variant_name text,
  qty numeric(12,3) not null,
  price numeric(12,2) not null,
  discount numeric(12,2) not null default 0,
  tax numeric(12,2) not null default 0,
  line_total numeric(12,2) not null,
  cost_price_snapshot numeric(12,2) not null default 0
);
create index if not exists order_items_order_idx on order_items (order_id);
create index if not exists order_items_gym_product_idx on order_items (gym_id, product_id);

create table if not exists order_payments (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  order_id uuid not null references orders(id) on delete cascade,
  amount numeric(12,2) not null,
  utr text,
  paid_at timestamptz,
  proof_url text,
  proof_type text not null default 'image',
  status text not null default 'submitted',
  note text,
  verified_by uuid references users(id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists order_payments_order_idx on order_payments (order_id);
-- UTR ek hi baar use ho (submitted/verified rows ke beech), double payment claim na ho.
create unique index if not exists order_payments_utr_uq on order_payments (gym_id, lower(utr)) where utr is not null and status in ('submitted','verified');

create table if not exists order_status_history (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  order_id uuid not null references orders(id) on delete cascade,
  status text not null,
  changed_by uuid references users(id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists order_status_history_order_idx on order_status_history (order_id, created_at);

create table if not exists stock_reservations (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  order_id uuid not null references orders(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  variant_id uuid references product_variants(id) on delete cascade,
  qty numeric(12,3) not null,
  expires_at timestamptz not null,
  released boolean not null default false,
  consumed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists stock_reservations_order_idx on stock_reservations (order_id);
create index if not exists stock_reservations_live_idx on stock_reservations (gym_id, product_id, variant_id) where released = false and consumed = false;

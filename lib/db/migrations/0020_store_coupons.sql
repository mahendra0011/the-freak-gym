-- Store discount coupons for member online orders.
create table if not exists store_coupons (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  code text not null,
  description text,
  discount_type text not null default 'percent',
  value numeric(12,2) not null,
  min_order_amount numeric(12,2) not null default 0,
  max_discount numeric(12,2),
  usage_limit integer,
  used_count integer not null default 0,
  starts_at timestamptz,
  ends_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index if not exists store_coupons_gym_code_uq on store_coupons (gym_id, lower(code)) where deleted_at is null;

alter table orders add column if not exists coupon_id uuid references store_coupons(id) on delete set null;
alter table orders add column if not exists coupon_code text;

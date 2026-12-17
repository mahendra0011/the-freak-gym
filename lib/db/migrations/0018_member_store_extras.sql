-- Member store extras: wishlist, back-in-stock notify, product reviews.

create table if not exists wishlist (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  member_id uuid not null references members(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (member_id, product_id)
);
create index if not exists wishlist_member_idx on wishlist (member_id, created_at desc);

create table if not exists product_notify_requests (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  member_id uuid not null references members(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  notified_at timestamptz,
  created_at timestamptz not null default now(),
  unique (member_id, product_id)
);
create index if not exists product_notify_product_idx on product_notify_requests (product_id) where notified_at is null;

create table if not exists product_reviews (
  id uuid primary key default gen_random_uuid(),
  gym_id uuid not null references gyms(id) on delete cascade,
  member_id uuid not null references members(id) on delete cascade,
  product_id uuid not null references products(id) on delete cascade,
  order_id uuid references orders(id) on delete set null,
  rating integer not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now(),
  unique (member_id, order_id, product_id)
);
create index if not exists product_reviews_product_idx on product_reviews (product_id, created_at desc);

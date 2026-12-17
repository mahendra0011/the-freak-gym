-- Home delivery for member store orders.
alter table orders add column if not exists delivery_address text;
alter table orders add column if not exists delivery_charge numeric(12,2) not null default 0;

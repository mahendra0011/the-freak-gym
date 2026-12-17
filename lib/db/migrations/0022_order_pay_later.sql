-- Member orders paid later on the member's store account (credit / due).
alter table orders add column if not exists pay_later boolean not null default false;

-- Loyalty points redeemed on a member order (refunded on cancel/reject/timeout).
alter table orders add column if not exists loyalty_points integer not null default 0;

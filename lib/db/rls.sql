-- FREAK OS · Row Level Security policies
-- Apply after migrations: npm run db:rls
--
-- The app sets the tenant for each request/transaction:
--   select set_config('app.gym_id', '<uuid>', true);
-- (see lib/db/client.ts → withTenant)
--
-- NOTE: table owners / superusers bypass RLS. In production the API should
-- connect as a non-owner role (or use FORCE ROW LEVEL SECURITY) for these
-- policies to be a real second line of defence. The API also always filters
-- by gym_id itself.

create or replace function app_gym_id() returns uuid
language sql stable as $$
  select nullif(current_setting('app.gym_id', true), '')::uuid
$$;

-- Identity & tenancy -------------------------------------------------
alter table gyms enable row level security;
drop policy if exists gyms_tenant on gyms;
create policy gyms_tenant on gyms
  using (id = app_gym_id()) with check (id = app_gym_id());

alter table branches enable row level security;
drop policy if exists branches_tenant on branches;
create policy branches_tenant on branches
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table users enable row level security;
drop policy if exists users_tenant on users;
create policy users_tenant on users
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table staff enable row level security;
drop policy if exists staff_tenant on staff;
create policy staff_tenant on staff
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table sessions enable row level security;
drop policy if exists sessions_tenant on sessions;
create policy sessions_tenant on sessions
  using (exists (select 1 from users u where u.id = sessions.user_id and u.gym_id = app_gym_id()));

alter table otp_codes enable row level security; -- service-only, no policy

alter table audit_logs enable row level security;
drop policy if exists audit_tenant on audit_logs;
create policy audit_tenant on audit_logs
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

-- Members & membership ----------------------------------------------
alter table batches enable row level security;
drop policy if exists batches_tenant on batches;
create policy batches_tenant on batches
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table membership_plans enable row level security;
drop policy if exists plans_tenant on membership_plans;
create policy plans_tenant on membership_plans
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table addon_services enable row level security;
drop policy if exists addons_tenant on addon_services;
create policy addons_tenant on addon_services
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table members enable row level security;
drop policy if exists members_tenant on members;
create policy members_tenant on members
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table member_documents enable row level security;
drop policy if exists member_docs_tenant on member_documents;
create policy member_docs_tenant on member_documents
  using (exists (select 1 from members m where m.id = member_documents.member_id and m.gym_id = app_gym_id()))
  with check (exists (select 1 from members m where m.id = member_documents.member_id and m.gym_id = app_gym_id()));

alter table subscriptions enable row level security;
drop policy if exists subs_tenant on subscriptions;
create policy subs_tenant on subscriptions
  using (exists (select 1 from members m where m.id = subscriptions.member_id and m.gym_id = app_gym_id()))
  with check (exists (select 1 from members m where m.id = subscriptions.member_id and m.gym_id = app_gym_id()));

alter table freezes enable row level security;
drop policy if exists freezes_tenant on freezes;
create policy freezes_tenant on freezes
  using (exists (select 1 from subscriptions s join members m on m.id = s.member_id
                 where s.id = freezes.subscription_id and m.gym_id = app_gym_id()))
  with check (exists (select 1 from subscriptions s join members m on m.id = s.member_id
                 where s.id = freezes.subscription_id and m.gym_id = app_gym_id()));

alter table pt_packs enable row level security;
drop policy if exists pt_packs_tenant on pt_packs;
create policy pt_packs_tenant on pt_packs
  using (exists (select 1 from members m where m.id = pt_packs.member_id and m.gym_id = app_gym_id()))
  with check (exists (select 1 from members m where m.id = pt_packs.member_id and m.gym_id = app_gym_id()));

alter table pt_sessions enable row level security;
drop policy if exists pt_sessions_tenant on pt_sessions;
create policy pt_sessions_tenant on pt_sessions
  using (exists (select 1 from pt_packs p join members m on m.id = p.member_id
                 where p.id = pt_sessions.pt_pack_id and m.gym_id = app_gym_id()))
  with check (exists (select 1 from pt_packs p join members m on m.id = p.member_id
                 where p.id = pt_sessions.pt_pack_id and m.gym_id = app_gym_id()));

alter table coupons enable row level security;
drop policy if exists coupons_tenant on coupons;
create policy coupons_tenant on coupons
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table referrals enable row level security;
drop policy if exists referrals_tenant on referrals;
create policy referrals_tenant on referrals
  using (exists (select 1 from members m where m.id = referrals.referrer_id and m.gym_id = app_gym_id()))
  with check (exists (select 1 from members m where m.id = referrals.referrer_id and m.gym_id = app_gym_id()));

-- Money ---------------------------------------------------------------
alter table invoices enable row level security;
drop policy if exists invoices_tenant on invoices;
create policy invoices_tenant on invoices
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table payments enable row level security;
drop policy if exists payments_tenant on payments;
create policy payments_tenant on payments
  using (exists (select 1 from members m where m.id = payments.member_id and m.gym_id = app_gym_id()))
  with check (exists (select 1 from members m where m.id = payments.member_id and m.gym_id = app_gym_id()));

alter table dues enable row level security;
drop policy if exists dues_tenant on dues;
create policy dues_tenant on dues
  using (exists (select 1 from invoices i where i.id = dues.invoice_id and i.gym_id = app_gym_id()))
  with check (exists (select 1 from invoices i where i.id = dues.invoice_id and i.gym_id = app_gym_id()));

alter table credit_notes enable row level security;
drop policy if exists credit_notes_tenant on credit_notes;
create policy credit_notes_tenant on credit_notes
  using (exists (select 1 from invoices i where i.id = credit_notes.invoice_id and i.gym_id = app_gym_id()));

alter table cash_book enable row level security;
drop policy if exists cash_book_tenant on cash_book;
create policy cash_book_tenant on cash_book
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table expenses enable row level security;
drop policy if exists expenses_tenant on expenses;
create policy expenses_tenant on expenses
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

-- Attendance -----------------------------------------------------------
alter table attendance enable row level security;
drop policy if exists attendance_tenant on attendance;
create policy attendance_tenant on attendance
  using (exists (select 1 from members m where m.id = attendance.member_id and m.gym_id = app_gym_id()))
  with check (exists (select 1 from members m where m.id = attendance.member_id and m.gym_id = app_gym_id()));

alter table staff_attendance enable row level security;
drop policy if exists staff_att_tenant on staff_attendance;
create policy staff_att_tenant on staff_attendance
  using (exists (select 1 from staff s where s.id = staff_attendance.staff_id and s.gym_id = app_gym_id()));

-- CRM & comms -----------------------------------------------------------
alter table leads enable row level security;
drop policy if exists leads_tenant on leads;
create policy leads_tenant on leads
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table lead_activities enable row level security;
drop policy if exists lead_activities_tenant on lead_activities;
create policy lead_activities_tenant on lead_activities
  using (exists (select 1 from leads l where l.id = lead_activities.lead_id and l.gym_id = app_gym_id()));

alter table message_templates enable row level security;
drop policy if exists templates_tenant on message_templates;
create policy templates_tenant on message_templates
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table message_logs enable row level security;
drop policy if exists message_logs_tenant on message_logs;
create policy message_logs_tenant on message_logs
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

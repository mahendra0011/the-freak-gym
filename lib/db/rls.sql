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

-- Inventory, classes, ops (added after initial audit) -----------------
alter table equipment enable row level security;
drop policy if exists equipment_tenant on equipment;
create policy equipment_tenant on equipment
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table lockers enable row level security;
drop policy if exists lockers_tenant on lockers;
create policy lockers_tenant on lockers
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table products enable row level security;
drop policy if exists products_tenant on products;
create policy products_tenant on products
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table classes enable row level security;
drop policy if exists classes_tenant on classes;
create policy classes_tenant on classes
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table class_bookings enable row level security;
drop policy if exists class_bookings_tenant on class_bookings;
create policy class_bookings_tenant on class_bookings
  using (exists (select 1 from members m where m.id = class_bookings.member_id and m.gym_id = app_gym_id()))
  with check (exists (select 1 from members m where m.id = class_bookings.member_id and m.gym_id = app_gym_id()));

alter table credit_wallet enable row level security;
drop policy if exists credit_wallet_tenant on credit_wallet;
create policy credit_wallet_tenant on credit_wallet
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table credit_txns enable row level security;
drop policy if exists credit_txns_tenant on credit_txns;
create policy credit_txns_tenant on credit_txns
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table chat_threads enable row level security;
drop policy if exists chat_threads_tenant on chat_threads;
create policy chat_threads_tenant on chat_threads
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table chat_messages enable row level security;
drop policy if exists chat_messages_tenant on chat_messages;
create policy chat_messages_tenant on chat_messages
  using (exists (select 1 from chat_threads t where t.id = chat_messages.thread_id and t.gym_id = app_gym_id()))
  with check (exists (select 1 from chat_threads t where t.id = chat_messages.thread_id and t.gym_id = app_gym_id()));

alter table tasks enable row level security;
drop policy if exists tasks_tenant on tasks;
create policy tasks_tenant on tasks
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table checklist_runs enable row level security;
drop policy if exists checklist_tenant on checklist_runs;
create policy checklist_tenant on checklist_runs
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table sales enable row level security;
drop policy if exists sales_tenant on sales;
create policy sales_tenant on sales
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table sale_items enable row level security;
drop policy if exists sale_items_tenant on sale_items;
create policy sale_items_tenant on sale_items
  using (exists (select 1 from sales s where s.id = sale_items.sale_id and s.gym_id = app_gym_id()))
  with check (exists (select 1 from sales s where s.id = sale_items.sale_id and s.gym_id = app_gym_id()));

alter table suppliers enable row level security;
drop policy if exists suppliers_tenant on suppliers;
create policy suppliers_tenant on suppliers
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table purchases enable row level security;
drop policy if exists purchases_tenant on purchases;
create policy purchases_tenant on purchases
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table challenges enable row level security;
drop policy if exists challenges_tenant on challenges;
create policy challenges_tenant on challenges
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table form_check_submissions enable row level security;
drop policy if exists form_checks_tenant on form_check_submissions;
create policy form_checks_tenant on form_check_submissions
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

-- Member-owned coaching/health tables (via members.gym_id) ------------
alter table member_goals enable row level security;
drop policy if exists member_goals_tenant on member_goals;
create policy member_goals_tenant on member_goals
  using (exists (select 1 from members m where m.id = member_goals.member_id and m.gym_id = app_gym_id()))
  with check (exists (select 1 from members m where m.id = member_goals.member_id and m.gym_id = app_gym_id()));

alter table nutrition_targets enable row level security;
drop policy if exists nutrition_targets_tenant on nutrition_targets;
create policy nutrition_targets_tenant on nutrition_targets
  using (exists (select 1 from members m where m.id = nutrition_targets.member_id and m.gym_id = app_gym_id()))
  with check (exists (select 1 from members m where m.id = nutrition_targets.member_id and m.gym_id = app_gym_id()));

alter table body_metrics enable row level security;
drop policy if exists body_metrics_tenant on body_metrics;
create policy body_metrics_tenant on body_metrics
  using (exists (select 1 from members m where m.id = body_metrics.member_id and m.gym_id = app_gym_id()))
  with check (exists (select 1 from members m where m.id = body_metrics.member_id and m.gym_id = app_gym_id()));

alter table health_samples enable row level security;
drop policy if exists health_samples_tenant on health_samples;
create policy health_samples_tenant on health_samples
  using (exists (select 1 from members m where m.id = health_samples.member_id and m.gym_id = app_gym_id()))
  with check (exists (select 1 from members m where m.id = health_samples.member_id and m.gym_id = app_gym_id()));

alter table food_logs enable row level security;
drop policy if exists food_logs_tenant on food_logs;
create policy food_logs_tenant on food_logs
  using (exists (select 1 from members m where m.id = food_logs.member_id and m.gym_id = app_gym_id()))
  with check (exists (select 1 from members m where m.id = food_logs.member_id and m.gym_id = app_gym_id()));

alter table diet_plans enable row level security;
drop policy if exists diet_plans_tenant on diet_plans;
create policy diet_plans_tenant on diet_plans
  using (exists (select 1 from members m where m.id = diet_plans.member_id and m.gym_id = app_gym_id()))
  with check (exists (select 1 from members m where m.id = diet_plans.member_id and m.gym_id = app_gym_id()));

alter table diet_plan_meals enable row level security;
drop policy if exists diet_plan_meals_tenant on diet_plan_meals;
create policy diet_plan_meals_tenant on diet_plan_meals
  using (exists (select 1 from diet_plans p join members m on m.id = p.member_id where p.id = diet_plan_meals.plan_id and m.gym_id = app_gym_id()))
  with check (exists (select 1 from diet_plans p join members m on m.id = p.member_id where p.id = diet_plan_meals.plan_id and m.gym_id = app_gym_id()));

alter table workout_sessions enable row level security;
drop policy if exists workout_sessions_tenant on workout_sessions;
create policy workout_sessions_tenant on workout_sessions
  using (exists (select 1 from members m where m.id = workout_sessions.member_id and m.gym_id = app_gym_id()))
  with check (exists (select 1 from members m where m.id = workout_sessions.member_id and m.gym_id = app_gym_id()));

alter table workout_sets enable row level security;
drop policy if exists workout_sets_tenant on workout_sets;
create policy workout_sets_tenant on workout_sets
  using (exists (select 1 from workout_sessions ws join members m on m.id = ws.member_id where ws.id = workout_sets.session_id and m.gym_id = app_gym_id()))
  with check (exists (select 1 from workout_sessions ws join members m on m.id = ws.member_id where ws.id = workout_sets.session_id and m.gym_id = app_gym_id()));

alter table notifications enable row level security;
drop policy if exists notifications_tenant on notifications;
create policy notifications_tenant on notifications
  using (exists (select 1 from users u where u.id = notifications.user_id and u.gym_id = app_gym_id()))
  with check (exists (select 1 from users u where u.id = notifications.user_id and u.gym_id = app_gym_id()));

-- Push subscriptions are per user/device, same tenant rule as notifications.
alter table push_subscriptions enable row level security;
drop policy if exists push_subscriptions_tenant on push_subscriptions;
create policy push_subscriptions_tenant on push_subscriptions
  using (exists (select 1 from users u where u.id = push_subscriptions.user_id and u.gym_id = app_gym_id()))
  with check (exists (select 1 from users u where u.id = push_subscriptions.user_id and u.gym_id = app_gym_id()));


-- =====================================================================
-- STORE MODULE RLS (migration 0013_store_module)
-- =====================================================================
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

-- =====================================================================
-- STAFF HR / PAYROLL RLS (migration 0015_staff_hr)
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array[
    'shifts', 'shift_roster', 'staff_payroll_settings', 'staff_trainer_profiles',
    'staff_certifications', 'staff_documents', 'leave_types', 'leave_requests',
    'leave_balances', 'salary_runs', 'payslips', 'salary_payments', 'staff_advances',
    'staff_increments', 'commission_entries', 'staff_warnings', 'staff_ratings', 'staff_notes'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_tenant', t);
    execute format(
      'create policy %I on %I using (gym_id = app_gym_id()) with check (gym_id = app_gym_id())',
      t || '_tenant', t
    );
  end loop;
end $$;

-- =====================================================================
-- MEMBER ORDERS RLS (migration 0017_member_orders)
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array[
    'orders', 'order_items', 'order_payments', 'order_status_history', 'stock_reservations',
    'wishlist', 'product_notify_requests', 'product_reviews', 'store_coupons'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_tenant', t);
    execute format(
      'create policy %I on %I using (gym_id = app_gym_id()) with check (gym_id = app_gym_id())',
      t || '_tenant', t
    );
  end loop;
end $$;

-- Member hydration logs (via members.gym_id) --------------------------
alter table hydration_logs enable row level security;
drop policy if exists hydration_logs_tenant on hydration_logs;
create policy hydration_logs_tenant on hydration_logs
  using (exists (select 1 from members m where m.id = hydration_logs.member_id and m.gym_id = app_gym_id()))
  with check (exists (select 1 from members m where m.id = hydration_logs.member_id and m.gym_id = app_gym_id()));

-- Member app: community, friends, challenges, cardio (migration 0024) ----
alter table challenge_participants enable row level security;
drop policy if exists challenge_participants_tenant on challenge_participants;
create policy challenge_participants_tenant on challenge_participants
  using (exists (select 1 from challenges c where c.id = challenge_participants.challenge_id and c.gym_id = app_gym_id()))
  with check (exists (select 1 from challenges c where c.id = challenge_participants.challenge_id and c.gym_id = app_gym_id()));

alter table member_friends enable row level security;
drop policy if exists member_friends_tenant on member_friends;
create policy member_friends_tenant on member_friends
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table community_posts enable row level security;
drop policy if exists community_posts_tenant on community_posts;
create policy community_posts_tenant on community_posts
  using (gym_id = app_gym_id()) with check (gym_id = app_gym_id());

alter table cardio_sessions enable row level security;
drop policy if exists cardio_sessions_tenant on cardio_sessions;
create policy cardio_sessions_tenant on cardio_sessions
  using (exists (select 1 from members m where m.id = cardio_sessions.member_id and m.gym_id = app_gym_id()))
  with check (exists (select 1 from members m where m.id = cardio_sessions.member_id and m.gym_id = app_gym_id()));
-- Member app: wellness engine (migration 0025) ----------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'wellness_logs', 'injuries', 'body_scans', 'health_reports',
    'thali_corrections', 'wearable_connections'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_tenant', t);
    execute format(
      'create policy %I on %I using (exists (select 1 from members m where m.id = %I.member_id and m.gym_id = app_gym_id())) with check (exists (select 1 from members m where m.id = %I.member_id and m.gym_id = app_gym_id()))',
      t || '_tenant', t, t, t
    );
  end loop;
end $$;

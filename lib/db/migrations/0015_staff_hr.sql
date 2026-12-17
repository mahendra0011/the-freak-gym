-- ---------------------------------------------------------------------
-- Staff HR, payroll & operations
-- ---------------------------------------------------------------------

-- 1. Staff employment columns -----------------------------------------
alter table staff add column if not exists employee_id text;
--> statement-breakpoint
alter table staff add column if not exists joining_date date;
--> statement-breakpoint
alter table staff add column if not exists employment_type text not null default 'full_time';
--> statement-breakpoint
alter table staff add column if not exists probation_end date;
--> statement-breakpoint
alter table staff add column if not exists weekly_off text[];
--> statement-breakpoint
alter table staff add column if not exists deleted_at timestamptz;
--> statement-breakpoint
alter table staff add column if not exists updated_at timestamptz not null default now();
--> statement-breakpoint
create unique index if not exists staff_employee_id_uq on staff (gym_id, employee_id);
--> statement-breakpoint
-- backfill from the legacy salary_json.profile blob
update staff set
  joining_date = case
    when (salary_json->'profile'->>'joiningDate') ~ '^\d{4}-\d{2}-\d{2}$'
    then (salary_json->'profile'->>'joiningDate')::date else null end,
  employment_type = coalesce(nullif(salary_json->'profile'->>'employmentType', ''), 'full_time')
where salary_json is not null;
--> statement-breakpoint

-- 2. Shifts & roster ---------------------------------------------------
create table shifts (
  id            uuid primary key default gen_random_uuid(),
  gym_id        uuid not null references gyms(id) on delete cascade,
  name          text not null check (length(btrim(name)) between 1 and 60),
  start_time    time not null,
  end_time      time not null,
  grace_minutes integer not null default 10 check (grace_minutes between 0 and 120),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
--> statement-breakpoint
create unique index shifts_gym_name_uq on shifts (gym_id, name);
--> statement-breakpoint

create table shift_roster (
  id          uuid primary key default gen_random_uuid(),
  gym_id      uuid not null references gyms(id) on delete cascade,
  staff_id    uuid not null references staff(id) on delete cascade,
  shift_id    uuid references shifts(id) on delete set null,
  work_date   date not null,
  note        text,
  created_by  uuid references users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
--> statement-breakpoint
create unique index shift_roster_staff_date_uq on shift_roster (staff_id, work_date);
--> statement-breakpoint
create index shift_roster_gym_date_idx on shift_roster (gym_id, work_date);
--> statement-breakpoint

-- 3. Staff attendance upgrades ----------------------------------------
alter table staff_attendance add column if not exists gym_id uuid references gyms(id) on delete cascade;
--> statement-breakpoint
alter table staff_attendance add column if not exists work_date date;
--> statement-breakpoint
alter table staff_attendance add column if not exists status text not null default 'present';
--> statement-breakpoint
alter table staff_attendance add column if not exists method text not null default 'app';
--> statement-breakpoint
alter table staff_attendance add column if not exists notes text;
--> statement-breakpoint
alter table staff_attendance add column if not exists late_minutes integer not null default 0;
--> statement-breakpoint
alter table staff_attendance add column if not exists overtime_minutes integer not null default 0;
--> statement-breakpoint
alter table staff_attendance add column if not exists edited_by uuid references users(id) on delete set null;
--> statement-breakpoint
alter table staff_attendance add column if not exists edit_reason text;
--> statement-breakpoint
alter table staff_attendance add column if not exists updated_at timestamptz not null default now();
--> statement-breakpoint
update staff_attendance sa
set gym_id = s.gym_id,
    work_date = (sa.in_at at time zone 'Asia/Kolkata')::date
from staff s
where s.id = sa.staff_id and (sa.gym_id is null or sa.work_date is null);
--> statement-breakpoint
create index if not exists staff_attendance_gym_date_idx on staff_attendance (gym_id, work_date);
--> statement-breakpoint

-- 4. Payroll settings & trainer profile -------------------------------
create table staff_payroll_settings (
  staff_id                  uuid primary key references staff(id) on delete cascade,
  gym_id                    uuid not null references gyms(id) on delete cascade,
  salary_type               text not null default 'fixed',
  monthly_salary            numeric(12,2) not null default 0,
  per_session_rate          numeric(10,2) not null default 0,
  commission_percent        numeric(5,2)  not null default 0,
  product_commission_percent numeric(5,2) not null default 0,
  overtime_rate             numeric(10,2) not null default 0,
  late_deduction_per_hour   numeric(10,2) not null default 0,
  payment_mode              text not null default 'bank',
  bank_account_enc          text,
  ifsc                      text,
  upi_id                    text,
  can_view_revenue          boolean not null default false,
  created_at                timestamptz not null default now(),
  updated_at                timestamptz not null default now()
);
--> statement-breakpoint

create table staff_trainer_profiles (
  staff_id         uuid primary key references staff(id) on delete cascade,
  gym_id           uuid not null references gyms(id) on delete cascade,
  specializations  text[],
  experience_years integer not null default 0,
  capacity         integer not null default 25,
  bio              text,
  show_on_app      boolean not null default true,
  updated_at       timestamptz not null default now()
);
--> statement-breakpoint

-- 5. Documents & certifications ---------------------------------------
create table staff_certifications (
  id          uuid primary key default gen_random_uuid(),
  gym_id      uuid not null references gyms(id) on delete cascade,
  staff_id    uuid not null references staff(id) on delete cascade,
  name        text not null,
  issuer      text,
  number      text,
  issue_date  date,
  expiry_date date,
  file_url    text,
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz
);
--> statement-breakpoint
create index staff_certifications_staff_idx on staff_certifications (staff_id);
--> statement-breakpoint

create table staff_documents (
  id            uuid primary key default gen_random_uuid(),
  gym_id        uuid not null references gyms(id) on delete cascade,
  staff_id      uuid not null references staff(id) on delete cascade,
  doc_type      text not null,
  number_masked text,
  number_enc    text,
  file_name     text,
  file_url      text,
  expiry_date   date,
  uploaded_by   uuid references users(id) on delete set null,
  uploaded_at   timestamptz not null default now(),
  deleted_at    timestamptz
);
--> statement-breakpoint
create index staff_documents_staff_idx on staff_documents (staff_id);
--> statement-breakpoint

-- 6. Leave management --------------------------------------------------
create table leave_types (
  id           uuid primary key default gen_random_uuid(),
  gym_id       uuid not null references gyms(id) on delete cascade,
  name         text not null,
  paid         boolean not null default true,
  yearly_quota integer not null default 0,
  created_at   timestamptz not null default now()
);
--> statement-breakpoint
create unique index leave_types_gym_name_uq on leave_types (gym_id, name);
--> statement-breakpoint

create table leave_requests (
  id                    uuid primary key default gen_random_uuid(),
  gym_id                uuid not null references gyms(id) on delete cascade,
  staff_id              uuid not null references staff(id) on delete cascade,
  type_id               uuid not null references leave_types(id) on delete restrict,
  from_date             date not null,
  to_date               date not null,
  days                  numeric(5,1) not null,
  reason                text,
  status                text not null default 'pending',
  approved_by           uuid references users(id) on delete set null,
  decided_at            timestamptz,
  replacement_staff_id  uuid references staff(id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  check (to_date >= from_date)
);
--> statement-breakpoint
create index leave_requests_gym_status_idx on leave_requests (gym_id, status);
--> statement-breakpoint
create index leave_requests_staff_idx on leave_requests (staff_id, from_date);
--> statement-breakpoint

create table leave_balances (
  id       uuid primary key default gen_random_uuid(),
  gym_id   uuid not null references gyms(id) on delete cascade,
  staff_id uuid not null references staff(id) on delete cascade,
  type_id  uuid not null references leave_types(id) on delete cascade,
  year     integer not null,
  quota    numeric(5,1) not null default 0,
  used     numeric(5,1) not null default 0
);
--> statement-breakpoint
create unique index leave_balances_uq on leave_balances (staff_id, type_id, year);
--> statement-breakpoint

-- 7. Salary runs, payslips, payouts, advances, increments --------------
create table salary_runs (
  id          uuid primary key default gen_random_uuid(),
  gym_id      uuid not null references gyms(id) on delete cascade,
  month       text not null,
  status      text not null default 'draft',
  totals_json jsonb,
  created_by  uuid references users(id) on delete set null,
  locked_at   timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
--> statement-breakpoint
create unique index salary_runs_gym_month_uq on salary_runs (gym_id, month);
--> statement-breakpoint

create table payslips (
  id                uuid primary key default gen_random_uuid(),
  gym_id            uuid not null references gyms(id) on delete cascade,
  staff_id          uuid not null references staff(id) on delete cascade,
  salary_run_id     uuid references salary_runs(id) on delete set null,
  month             text not null,
  base_salary       numeric(12,2) not null default 0,
  per_day_salary    numeric(12,2) not null default 0,
  working_days      integer not null default 0,
  present_days      numeric(5,1) not null default 0,
  paid_leave_days   numeric(5,1) not null default 0,
  unpaid_leave_days numeric(5,1) not null default 0,
  absent_days       numeric(5,1) not null default 0,
  overtime_hours    numeric(6,1) not null default 0,
  overtime_pay      numeric(12,2) not null default 0,
  pt_earnings       numeric(12,2) not null default 0,
  commission_amount numeric(12,2) not null default 0,
  bonus             numeric(12,2) not null default 0,
  late_deduction    numeric(12,2) not null default 0,
  absent_deduction  numeric(12,2) not null default 0,
  advance_recovery  numeric(12,2) not null default 0,
  other_deduction   numeric(12,2) not null default 0,
  gross             numeric(12,2) not null default 0,
  deductions        numeric(12,2) not null default 0,
  net               numeric(12,2) not null default 0,
  status            text not null default 'draft',
  paid_amount       numeric(12,2) not null default 0,
  generated_at      timestamptz not null default now(),
  locked_at         timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
--> statement-breakpoint
create unique index payslips_staff_month_uq on payslips (staff_id, month);
--> statement-breakpoint

create table salary_payments (
  id         uuid primary key default gen_random_uuid(),
  gym_id     uuid not null references gyms(id) on delete cascade,
  staff_id   uuid not null references staff(id) on delete cascade,
  payslip_id uuid references payslips(id) on delete set null,
  amount     numeric(12,2) not null,
  mode       text not null default 'bank',
  reference  text,
  proof_url  text,
  paid_on    date not null,
  paid_by    uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);
--> statement-breakpoint
create index salary_payments_staff_idx on salary_payments (staff_id, paid_on);
--> statement-breakpoint

create table staff_advances (
  id               uuid primary key default gen_random_uuid(),
  gym_id           uuid not null references gyms(id) on delete cascade,
  staff_id         uuid not null references staff(id) on delete cascade,
  amount           numeric(12,2) not null,
  given_on         date not null,
  monthly_recovery numeric(12,2) not null default 0,
  recovered        numeric(12,2) not null default 0,
  balance          numeric(12,2) not null,
  status           text not null default 'open',
  notes            text,
  created_by       uuid references users(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
--> statement-breakpoint
create index staff_advances_staff_idx on staff_advances (staff_id, status);
--> statement-breakpoint

create table staff_increments (
  id             uuid primary key default gen_random_uuid(),
  gym_id         uuid not null references gyms(id) on delete cascade,
  staff_id       uuid not null references staff(id) on delete cascade,
  old_salary     numeric(12,2) not null default 0,
  new_salary     numeric(12,2) not null,
  effective_date date not null,
  reason         text,
  created_by     uuid references users(id) on delete set null,
  created_at     timestamptz not null default now()
);
--> statement-breakpoint
create index staff_increments_staff_idx on staff_increments (staff_id);
--> statement-breakpoint

-- 8. Commissions, warnings, ratings, notes -----------------------------
create table commission_entries (
  id         uuid primary key default gen_random_uuid(),
  gym_id     uuid not null references gyms(id) on delete cascade,
  staff_id   uuid not null references staff(id) on delete cascade,
  source     text not null,
  source_id  text,
  amount     numeric(12,2) not null,
  status     text not null default 'pending',
  month      text not null,
  notes      text,
  created_at timestamptz not null default now()
);
--> statement-breakpoint
create index commission_entries_staff_month_idx on commission_entries (staff_id, month);
--> statement-breakpoint

create table staff_warnings (
  id         uuid primary key default gen_random_uuid(),
  gym_id     uuid not null references gyms(id) on delete cascade,
  staff_id   uuid not null references staff(id) on delete cascade,
  note       text not null,
  severity   text not null default 'warning',
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);
--> statement-breakpoint
create index staff_warnings_staff_idx on staff_warnings (staff_id);
--> statement-breakpoint

create table staff_ratings (
  id         uuid primary key default gen_random_uuid(),
  gym_id     uuid not null references gyms(id) on delete cascade,
  staff_id   uuid not null references staff(id) on delete cascade,
  member_id  uuid references members(id) on delete set null,
  rating     integer not null check (rating between 1 and 5),
  comment    text,
  created_at timestamptz not null default now()
);
--> statement-breakpoint
create index staff_ratings_staff_idx on staff_ratings (staff_id);
--> statement-breakpoint

create table staff_notes (
  id         uuid primary key default gen_random_uuid(),
  gym_id     uuid not null references gyms(id) on delete cascade,
  staff_id   uuid not null references staff(id) on delete cascade,
  note       text not null,
  created_by uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);
--> statement-breakpoint
create index staff_notes_staff_idx on staff_notes (staff_id);

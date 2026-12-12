# FREAK OS · Build TODO

> Gym Management + AI Fitness System (files 14-17). Marketing site is files 01-13.
> Legend: [x] done · [~] in progress · [ ] todo

## Phase 0 · Foundations

- [x] Plan docs 14-17 merged (no duplicate features)
- [x] RBAC roles & permission matrix (`lib/auth/permissions.ts`)
- [x] Drizzle schema + initial migration (`lib/db/schema.ts`, `lib/db/migrations/0000_init.sql`)
- [x] RLS tenant isolation (`lib/db/rls.sql`) + tenant transaction helper (`lib/db/client.ts`)
- [x] Membership domain rules: status engine, freeze, pro-rata/upgrade, renewal, dues aging (`lib/os/membership.ts`)
- [x] INR + IST date formatting (`lib/os/format.ts`)
- [x] DB scripts (`db:generate`, `db:migrate`, `db:push`, `db:rls`)
- [x] Fix circular TS type in `members.referredBy`
- [ ] `DATABASE_URL` set + Postgres running, apply migration + RLS (`npm run db:setup`)
- [x] Auth backend: signed-cookie sessions + revocable DB sessions (`lib/auth/session.ts`)
- [x] Auth API: `/api/v1/auth/login`, `/logout`, `/otp/send`, `/otp/verify`, `/api/v1/me`
- [x] OTP engine: hashed codes, 60s cooldown, 5-attempt limit, dev code display (`lib/auth/otp.ts`)
- [x] Auth UI wired to backend + protected dashboard (`requireUser`)
- [x] RBAC guard for API routes (`lib/auth/guard.ts`)
- [ ] SMS provider (MSG91) + DLT templates
- [x] Owner panel shell: sidebar, top bar, mobile bottom nav, dashboard + section placeholders (`app/(os)/owner`)
- [ ] Owner panel modules with real data (members, billing, attendance, CRM…)
- [x] Seed script: gym + branch + owner (`scripts/seed.mjs`, `npm run db:seed`)


## Phase 1 · MVP (Core Gym)

### Members
- [ ] M1 Admission form (photo, DOB, emergency contact)
- [ ] M2 PAR-Q + medical notes
- [ ] M3 Documents upload
- [ ] M4 Status engine (Trial/Active/Expiring/Expired/Frozen/Inactive/Blocked/Cancelled)
- [ ] M5 List: search, filters, expiring-first sort
- [ ] M6 Batches / groups
- [ ] M7 Custom member ID + custom fields
- [ ] M8 Membership card (PDF + QR)
- [ ] M9 Freeze / transfer / upgrade
- [ ] M11 Excel import/export
- [ ] M12 One-tap Call / WhatsApp / SMS
- [ ] M13 Member timeline

### Plans & Billing
- [ ] B1 Plan catalogue
- [ ] B2 PT packs + session balance
- [ ] B3 Add-on services
- [ ] B4 Admission fee, discount, coupon
- [ ] B5 Payment modes + part payment
- [ ] B8 GST invoice PDF + share
- [ ] B9 Dues tracker + aging
- [ ] B11 Daily cash book
- [ ] B12 Renewal flow
- [ ] B15 Backdated / pro-rata entry

### Attendance
- [ ] A1 Dynamic QR check-in (30s token)
- [ ] A2 Reception gate screen
- [ ] A4 Manual check-in/out
- [ ] A5 Expired/due alert at entry
- [ ] A7 Attendance history + calendar
- [ ] A8 Absent list

### CRM & Comms
- [ ] E1 Enquiry log
- [ ] E2 Pipeline + Hot/Warm/Cold
- [ ] E3 Follow-up reminders
- [ ] E4 Free trial pass
- [ ] E6 WhatsApp templates
- [ ] E9 Enquiry export
- [ ] C1 Bulk SMS / WhatsApp
- [ ] C2 Template manager
- [ ] C3 Automation triggers
- [ ] C4 Credit wallet
- [ ] C5 Push notifications
- [ ] C6 Broadcast

### Staff & Ops
- [ ] S1 Staff accounts + RBAC
- [ ] S2 Per-staff report visibility
- [ ] S4 Audit log
- [ ] X1 Expense log

### Reports
- [ ] R1 Dashboard buckets
- [ ] R2 Sales / Collection / Admission / Trend
- [ ] R3 Plan due / PT due
- [ ] R4 Revenue + dues aging

### Settings
- [ ] G2 Languages + currency
- [ ] G3 Invoice templates + branding
- [ ] G4 App lock
- [ ] G5 Backup / export
- [ ] G7 Gym hours, holidays, rules

### Member PWA
- [ ] U1 Phone OTP / gym code join
- [ ] U4 My membership + pay dues
- [ ] U5 QR + attendance history
- [ ] U8 Units, language, privacy

## Phase 2 · Coaching + Nutrition

- [ ] N1-N7 Calorie calc, AI diet v1, katori food DB, logging
- [ ] W1-W3, W5-W6, W12 Exercise library, programs, AI workout, set logging, progress
- [ ] T1-T4 Assign plans, approvals, progress card, Needs Attention
- [ ] K1-K3 Classes, booking, PT
- [ ] A6, A9 Crowd meter + heatmap
- [ ] B7, B10, B14 Online pay, refunds, referral
- [ ] E5, E7, E8 Lead capture, ROI, win-back
- [ ] X2-X3, I1-I4 Recurring expenses, P&L, equipment, lockers, POS
- [ ] R5-R8, R10-R11 Retention, heatmap, leads, P&L, GST
- [ ] U2-U3, U6-U7 Onboarding, dashboard, booking, chat
- [ ] M10, M14-M17 Family plans, tags, merge, self-signup, win-back

## Phase 3 · Smart

- [ ] N8-N12 Adaptive TDEE, gym-synced diet, festival/fasting, medical modes
- [ ] W4, W7-W9 Plan import, recovery map, home/rehab plans, injury mode
- [ ] Q1-Q3, Q5, Q7 AI coach, gamification, wearables, voice
- [ ] T5, R9 Owner copilot, churn prediction
- [ ] B6, B13 AutoPay, smart renewal
- [ ] A3, A10, A12 Biometric, equipment queue, geo-fence
- [ ] K4-K5 Calendar sync, trainer commission
- [ ] S3, S5-S6 Payroll, checklists, tasks
- [ ] G1 Multi-branch
- [ ] Expo member + owner apps

## Phase 4 · Scale

- [ ] W10-W11 Voice coach, AI form check
- [ ] W13-W14 Body scan, transformation reel
- [ ] N13-N14 Supplements, health report reader
- [ ] Q4, Q6 Community feed, habit/mood
- [ ] G6 White-label app

## Notes

- Rules/math deterministic; AI only explains/parses. Safety guardrails from file 16 §10.
- All times IST. All money INR. Multi-tenant by `gym_id` + `branch_id`.
- Schema starts with P1 tables; P2+ tables add karte jayenge.
- Auth queries (users/otp/sessions) run before a tenant is known. In production the DB role needs a controlled bypass (service role) or dedicated auth policies.
- SMS provider pending: OTP is logged server-side and shown in the UI only in development.

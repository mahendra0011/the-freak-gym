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
- [x] Owner panel modules (members, billing, attendance, plans, classes, leads, messages, reports, expenses, inventory, staff, settings) — DB fallback demo data ke saath
- [x] Seed script: gym + branch + owner (`scripts/seed.mjs`, `npm run db:seed`)


## Phase 1 · MVP (Core Gym)

### Members
- [~] M1 Admission form (basic, photo URL, plan+payment, batch, backdated start, emergency, consent done)
- [~] M2 PAR-Q (7 yes/no + conditions/injuries done; doctor-review flow pending)
- [~] M3 Documents (link-based add + list done; file upload/storage pending)
- [~] M4 Status engine (domain rules + block/unblock done; auto-update job pending)
- [~] M5 List: search + status filters + expiring-first sort done; unpaid/batch filters pending
- [x] M6 Batches / groups (create + assign in admission)
- [~] M7 Custom member ID (FRK-#### auto) + custom fields (Settings-defined, admission/profile)
- [~] M8 Membership card (printable card + QR done; PDF lib pending)
- [~] M9 Freeze/unfreeze + transfer + upgrade (pro-rata) done
- [ ] M10 Family / couple / corporate plans linking
- [~] M11 Excel import/export (CSV import + export done; Excel/format-mapping pending)
- [x] M12 One-tap Call / WhatsApp / SMS (profile header)
- [~] M13 Member timeline (basic events on profile)

### Plans & Billing
- [~] B1 Plan catalogue (list + add + edit + activate done; delete pending)
- [~] B2 PT packs + session balance (packs + balance + session-done deduct done)
- [~] B3 Add-on services (list + add done)
- [~] B4 Admission fee (in plan), discount pending; coupons (list + add done)
- [~] B5 Payment modes + part payment (modes + partial payments + admission pay-now done; installments pending)
- [~] B8 GST invoice (auto-numbered invoice + printable invoice page + WhatsApp share done; PDF lib pending)
- [~] B9 Dues tracker + aging (list, aging buckets, collect dialog done; installment-level partial pending)
- [~] B11 Daily cash book (cash in/out auto + close-day with counted cash done)
- [~] B12 Renewal flow (continue/today + invoice done; early bonus pending)
- [x] B10 Refund + credit note (owner-only done)
- [~] B15 Backdated / pro-rata entry (start date + upgrade pro-rata done)

### Attendance
- [x] A1 Dynamic QR check-in (30s HMAC token, member dashboard + gate verify)
- [x] A2 Reception gate screen (full-screen kiosk: allow/warn/deny + beep)
- [x] A4 Manual check-in/out
- [~] A5 Expired/due alert at entry (gate decision done; auto-block toggle pending)
- [~] A7 Attendance history + calendar (35-day calendar + list + streak done)
- [x] A6 Live crowd meter (inside count on gate/attendance)
- [x] A9 Peak-hour heatmap (reports)
- [x] A11 Staff attendance (self check-in/out + team list + shifts/roster + late/overtime + payroll) — see docs/STAFF-MODULE-STATUS.md
- [x] A8 Absent list (7+ days, WhatsApp follow-up)

### CRM & Comms
- [~] E1 Enquiry log (lead create + list done; activity log UI pending)
- [x] E2 Pipeline + Hot/Warm/Cold (kanban + stage moves)
- [~] E3 Follow-up reminders (follow-up date + due highlight; auto reminders pending)
- [~] E4 Free trial pass (start trial from lead: trial member + 3-day pass done; auto follow-up pending)
- [~] E5 Website form -> CRM auto-capture done (`/api/lead` inserts lead); ad webhooks pending
- [~] E7 Lead source ROI (source conversion in reports; ad-spend input pending)
- [~] E8 Win-back campaigns (expired segment + attention list done)
- [~] E6 WhatsApp templates (template manager + preview done; delivery provider pending)
- [x] E9 Enquiry export (CSV)
- [~] C1 Bulk SMS / WhatsApp (segment broadcast queue done; provider pending)
- [x] C2 Template manager (variables + preview)
- [~] C3 Automation triggers (engine queues expiry/expired/dues/absent/birthdays + manual run; cron + provider pending)
- [~] C4 Credit wallet (balance + top-up done; provider billing pending)
- [ ] C5 Push notifications
- [~] C7 In-app chat Owner <-> Member (member dashboard chat + owner Chat tab done)
- [~] C6 Broadcast (queued messages; provider pending)

### Staff & Ops
- [x] S1 Staff accounts + RBAC (add staff, preset + access level)
- [x] S2 Per-staff report visibility (revenueVisible toggle)
- [x] S4 Audit log (list on staff page)
- [x] X1 Expense log (add + category summary + CSV export)

### Reports
- [x] R1 Dashboard buckets (wired to real data on owner home)
- [x] R2 Sales / Collection / Admission / Trend (reports page)
- [x] R3 Plan due / PT due
- [~] R4 Revenue + dues aging (by-mode revenue done; aging in billing)
- [~] R5 Retention (rate on reports done; churn reasons pending)
- [x] R6 Attendance heatmap
- [x] R7 Lead conversion
- [x] R8 P&L (reports)
- [~] R10 Export (CSV gst/collection/expenses done)
- [~] R11 GST report export (CSV done)

### Settings
- [~] G2 Languages + currency (INR fixed; Hinglish UI pending)
- [~] G3 Invoice templates + branding (gym profile/GST done; templates pending)
- [ ] G4 App lock (member PIN lock done)
- [~] G5 Backup / export (JSON backup + CSV + PDF invoice/card done; scheduled/cloud pending)
- [~] G1 Multi-branch (branches CRUD done; branch-wise data switching pending)
- [~] G7 Gym hours, holidays, rules (branches + hours + holidays/rules fields done)

### Member PWA
- [x] U1 Phone OTP / gym code join (phone OTP + gym-code join card done)
- [~] U4 My membership + pay dues (plan card, days left, dues view done; online pay pending)
- [~] U5 QR + attendance history (dynamic QR + history done)
- [~] U6 Class + PT booking (member class booking done; locker status pending)
- [~] U8 Units, language, privacy (account basics done; units/lang settings pending)

## Phase 2 · Coaching + Nutrition

- [~] N1-N3 Calorie calc + goal timeline done (`lib/os/nutrition.ts`); N2 free calculators live at `/tools/calculators` (BMI/IBW/body-fat Navy/water/1RM/HR zones/MET)
- [~] N4-N7 Rule-based 7-day diet generation (foods seed DB, katori units, owner approve-first) + food logging (search/text/voice/photo/barcode sources) done; photo-AI/optimizer/LLM pending
- [~] W1-W3, W5-W6, W12 Exercise seed library + rule-based workout generator + set logging with PR detection + recovery map done; videos/progressive-overload suggestions pending
- [~] T1-T4 Needs Attention page (rules engine) + diet generate/approve from member profile done
- [~] K1-K3 Classes + booking/waitlist + PT packs done (basic); trainer calendar pending
- [~] A6, A9 Crowd meter (inside count) + heatmap done; equipment queue pending
- [x] B10 Refunds (owner-only + credit note)
- [ ] B7 Online pay (Razorpay), B14 Referral rewards
- [~] E5/E7/E8 Website->CRM done; ROI ad-spend + win-back campaigns partial (expired segment)
- [~] X2-X3, I1-I5 Recurring flag + P&L + equipment/lockers (assign/release)/POS (sell + stock)/suppliers/purchases done (basic)
- [x] R5-R8, R10-R11 Retention + heatmap + lead conversion + P&L + CSV exports done
- [~] U2-U3, U6-U7 Onboarding (goal/targets) + member dashboard (diet/workout/recovery) + booking + chat done
- [ ] M10, M14-M17 Family plans, tags, merge, self-signup, win-back

## Phase 3 · Smart

- [ ] N8 Adaptive TDEE done; N9-N12 gym-synced diet, festival/fasting, medical modes pending
- [~] W7 Recovery map done; W4 Plan import, W8/W9 modes pending
- [ ] Q1-Q3, Q5, Q7 AI coach, gamification, wearables, voice
- [ ] T5, R9 Owner copilot, churn prediction
- [ ] B6, B13 AutoPay, smart renewal
- [ ] A3, A10, A12 Biometric, equipment queue, geo-fence
- [ ] K4-K5 Calendar sync, trainer commission
- [x] S3 Staff attendance done (shifts, roster, late/overtime, payroll, payslips, advances); S5 Daily checklist done; S6 Tasks done
- [x] S7 Staff HR module (profile page, documents/certs, leave, permissions matrix, warnings/ratings/notes, commissions, trainer reassignment) — docs/STAFF-MODULE-STATUS.md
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
- Roles: owner / staff (4 presets + access levels) / member. Owner panel nav is permission-filtered and every owner page is permission-guarded (`requirePermission`). Demo accounts: member + owner (dev/seed).
- Admission with a plan auto-creates invoice (FRK/FY/seq) + due, and records pay-now if given.
- QR gate: member dashboard QR (qrcode lib) rotates every 30s; verify at `/owner/attendance/gate`.
- P2 tables added (migration `0001_os_p2_ops`): equipment, lockers, products, classes, class_bookings, credit_wallet, credit_txns.
- Client components must import pure types/constants from `lib/os/*-types.ts`, never DAL files directly (DB code in browser bundle breaks Turbopack build).

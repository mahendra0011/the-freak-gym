# Staff Management Module — Status

Updated: 2026-12-17 · Scope: plan §1–§18 (staff form, roles, permissions, `/owner/staff`, attendance, payroll, PT/commission, leave, documents, activity log, store link, DB, build order).

## Pehle kya tha (before this pass)

- Staff list + Add/Edit drawer (basic info, preset role, access level, salary, shift, weekly off, emergency contact, trainer fields, one document + one certification stored inside `staff.salary_json`).
- Preset permissions + access levels (`lib/auth/permissions.ts`).
- Self check-in / check-out, team attendance list, daily checklist, tasks, audit-log list.
- Insight tabs on `/owner/staff` read only from the staff row (mostly static placeholders); no payroll, payslips, advances, leaves, roster, warnings or real commissions.

## Ab kya hai (after this pass)

### Data layer
- `lib/db/migrations/0015_staff_hr.sql` + journal entry (applied): **18 new tables** and staff/attendance upgrades.
  - `shifts`, `shift_roster`, `staff_payroll_settings`, `staff_trainer_profiles`, `staff_certifications`, `staff_documents`, `leave_types`, `leave_requests`, `leave_balances`, `salary_runs`, `payslips`, `salary_payments`, `staff_advances`, `staff_increments`, `commission_entries`, `staff_warnings`, `staff_ratings`, `staff_notes`.
  - `staff`: `employee_id`, `joining_date`, `employment_type`, `probation_end`, `weekly_off[]`, `deleted_at`, `updated_at` (legacy JSON backfilled).
  - `staff_attendance`: `gym_id`, `work_date`, `status`, `method`, `late_minutes`, `overtime_minutes`, `edited_by`, `edit_reason`, `notes` (old rows backfilled).
- Drizzle definitions in `lib/db/schema.ts`, tenant RLS policies in `lib/db/rls.sql` (applied).
- AES-256-GCM field encryption for Aadhaar/PAN/bank (`lib/os/field-crypto.ts`); masked display (`XXXX 1234`).
- Pure payroll math (`lib/os/staff-payroll.ts`): per-day salary, absent/unpaid deductions, overtime, PT, commission, bonus, late deduction, advance recovery, net clamp; inclusive leave days; IST-safe working days.
- Tests: `tests/staff.test.mjs` (payroll, leave days, hours, working days, encryption roundtrip/tamper, masking). `npm test` = 67 passing.

### Services & actions
- `lib/os/staff-hr.ts`: dashboard (stats, alerts, rows, leaves, payslips, advances, documents, certs, roster, shifts, leave types, commissions, birthdays), per-staff profile, employment/payroll/trainer settings, permission updates (self-lock), documents/certs, leave request/approval + balances, roster/shift, manual attendance edit, advances/recovery, increments, warnings/notes/ratings, commission entries, payroll run/lock, salary payments (advance auto-recovery), bulk trainer reassignment, payslip PDF record, activity-log filters.
- `app/actions/staff-hr.ts`: 25 permission-guarded server actions with audit logging; owner-only for salary/bank/permissions/payroll; staff may only touch their own documents/certs/leave.
- Add/Edit staff now mirrors into HR tables: auto employee ID (`GYM-ST-001`), encrypted bank/UPI, trainer profile, documents, certifications. Sensitive fields are no longer written to the plaintext `salary_json`.
- Self check-in/out now records `gym_id` + IST `work_date`, late minutes vs rostered shift + grace, and overtime on checkout.
- Store link: staff-wise store commission comes from `sale_items.commission_amount`; returns reduce it proportionally (`returned_qty / qty`); POS discount limits already enforced by `resolveStoreActor`.

### UI
- `/owner/staff`: new **Staff Operations & Insights** panel (`StaffHR.tsx`) with 9 tabs: Attendance & Shifts, Payroll & Payslips, Payouts & Advances, Trainers & Commission, Documents & Certs, Permissions, Leaves, Duty Roster, HR & Birthdays. Month selector, real alerts, manual attendance form, payroll run/lock, payslip pay, advance entry/recovery, commission entry, doc/cert upload + WhatsApp “request docs”, editable permission matrix, leave approve/reject with replacement trainer, weekly roster grid + shift creation, trainer bulk reassignment, birthdays/probation.
- `/owner/staff/[id]`: full profile (`StaffProfile.tsx`) with Overview, Attendance, Payroll (salary structure, trainer profile, payslips + pay, advances, increments, commissions, payout history), Documents, Permissions, Leaves, Activity, HR (warnings, notes, ratings, emergency/medical info).
- Payslip PDF: `lib/os/staff-pdf.tsx` + `GET /api/v1/staff/payslips/[id]/pdf` (owner any, staff own only).
- Staff self-service: non-managers get a scoped dashboard (self only) and can open their own profile; the staff list, salaries, permission matrix and audit log are filtered server-side, not just hidden in UI.

## Plan section mapping

| Plan | Status | Notes |
|---|---|---|
| §1 Goals | ✅ | One page control, sensitive data owner-only, automatic attendance/salary/commission, expiry alerts, audit trail, OTP login |
| §2 Roles | 🟡 | 4 presets (manager/trainer/receptionist/accountant) + custom permission overrides; missing `store`/`cleaner` presets in the enum |
| §3 Add/Edit form | 🟡 | All sections present; photo upload, draft save, multi-cert and separate bank/IFSC/UPI fields live on the profile page instead of the drawer |
| §4 Permissions matrix | ✅ | Grouped matrix, per-staff overrides, self-change blocked, owner-only |
| §5 Page layout | ✅ | Header, stats, alerts, search/filter, list, collapsible insights |
| §6.1 Attendance & shifts | ✅ | Manual edit with reason + audit, late/overtime, roster; staff biometric/QR/geo methods not wired (member side has them) |
| §6.2 Payroll summary | ✅ | Structure, bank status, payslips, PDF |
| §6.3 Trainer PT load & commission | ✅ | Capacity, sessions, PT + store commission; retention % not computed |
| §6.4 Documents & certifications | ✅ | Upload/link, masked numbers, expiry alerts, request reminder |
| §6.5 Permissions & access | ✅ | Matrix + confirm + audit |
| §6.6 Leave & weekly off | ✅ | Types, balances, approve/reject, replacement trainer field; leave calendar not built |
| §6.7 Payouts & advance ledger | ✅ | Payments, advance recovery, balance; payment proof URL supported by DAL but not collected in UI |
| §6.8 Emergency & HR | ✅ | Blood group, emergency contact 1-click call, joining date, DOB, address |
| §6.9 Activity log | ✅ | Audit trail, per-staff filter; main-page filter limited to staff/date |
| §6.10 Trainer scorecard | 🟡 | Ratings + PT sessions; retention/no-show % missing |
| §6.11 Duty roster | 🟡 | Weekly grid via selects; drag-and-drop and swap requests missing |
| §6.12 Trainer assignment | ✅ | Capacity + bulk reassign of PT packs/members/batches/classes |
| §6.13 Store sales & commission | ✅ | Staff-wise sales, commission, discount limit |
| §6.14 Tasks & checklists | ✅ | Existing tasks + daily checklist |
| §6.15 Late / overtime | ✅ | Late minutes from roster grace, deduction rate, overtime pay |
| §6.16 Increment history | ✅ | Effective date + reason, updates salary |
| §6.17 Warnings / incidents | ✅ | Owner-only notes with severity |
| §6.18 Birthdays / anniversaries | ✅ | This week, on the HR tab |
| §6.19 Feedback / ratings | 🟡 | Staff-side rating entry; member-facing submission UI missing |
| §7 Profile page | ✅ | 8 tabs + actions (invite, call, WhatsApp, payslip PDF, pay) |
| §8 Business logic | ✅ | Salary formula, commission, attendance, alerts (on load), offboarding (deactivate + sessions revoked + reassignment) |
| §9 Security & privacy | 🟡 | OTP, server checks, encryption, masking, audit, session revoke, soft delete; private file storage/signed URLs not possible (no storage service in repo) |
| §10 Staff app view | 🟡 | Self-scoped staff page, own profile, check-in, payslip, leave, docs; no separate staff nav/tab shell |
| §11 Database design | ✅ | 18 tables; `staff_permissions` stays `permissions_json`, emergency contact stays in `salary_json.profile`, PT assignment reuses `pt_packs` |
| §12 API endpoints | ✅ | Implemented as server actions (project convention) + payslip PDF route |
| §13 Frontend structure | ✅ | Equivalent under `components/os/staff/` |
| §14 UI/UX | ✅ | Alerts/stats first, red/yellow/green, masking, cards on mobile, confirms via server guards, empty states |
| §15 Build phases | ✅ | Phases 1–4 delivered except items listed below |
| §16 Testing checklist | 🟡 | See below |
| §18 Store connection | ✅ | POS discount limits, `sales.created_by`, commission, return proration, audit log |

## Testing checklist

- [x] Duplicate phone rejected (`createStaff`/`updateStaff`)
- [x] Reception/staff can't see salary/profit/purchase price (scoped dashboard + existing permission gates)
- [x] Trainer sees only own members (scoped self view)
- [x] Staff cannot change own permissions (DAL + UI)
- [x] Permission changes effective immediately (DB-backed per request)
- [x] Inactive staff cannot log in (existing `isActive` + session revoke)
- [x] Late check-in marked from roster grace
- [x] Manual attendance edit requires reason + audit log
- [x] Salary math for absent/leave/overtime/advance (unit tests)
- [x] Locked payslip cannot be re-run/edited
- [x] Certification expiry alert 30/60/90 window (30-day alert; days computed)
- [x] Leave approval stores replacement trainer (auto PT reassignment is the separate Reassign tool)
- [x] Commission reduced on return (proportional to returned qty)
- [x] Aadhaar/bank masked
- [ ] Document files only for authorized users — blocked by no private storage; URLs are owner-supplied
- [x] Staff exit: deactivate + session revoke + bulk reassignment
- [ ] Mobile visual pass (responsive classes used, not screenshot-tested)

## Remaining (and why)

1. **File uploads** (profile photo, Aadhaar PDF, payment proof) need a storage backend; the repo currently has only a media upload route under concurrent development, so documents use URLs.
2. **Store / Cleaner presets** require a `staff_preset` enum migration; today they are reachable via custom permission overrides.
3. **Drag-and-drop roster / shift swap approvals** and **leave calendar** are UI polish on top of the working roster data.
4. **Retention / no-show scorecard metrics** need historical PT package data normalization.
5. **Daily scheduled alert job**: alerts are computed on page load; no cron job was added to avoid duplicating the existing notification scheduler.
6. **Member-facing trainer rating flow** (member app) is outside this module's current screens.
7. **Staff biometric/QR/geo attendance**: member-side methods exist; staff punches are app/manual today.
8. **Draft save / photo field in the drawer**, and **payment-proof input**: small UI additions.

## Verify

```bash
npm run db:migrate   # 0015 applied
npm run db:rls       # tenant policies
npm test             # 67 passing
npx tsc --noEmit
npm run build
```

Manual runtime checks performed against the configured DB: `/owner/staff` 200, `/owner/staff/[id]` 200, payslip PDF route 200 `application/pdf`, payroll run executed end-to-end.

# Admin / Owner Panel TODO (audit tracker)

Companion to `MEMBER_APP_TODO.md`. Tracks the line-by-line audit of the owner/staff
panel and the admin-side flows. Bugs fixed during the audit are listed with the
module; unchecked items are still to be read/verified.

## Foundations
- [x] Auth: `lib/auth/permissions.ts`, `guard.ts`, `session.ts`, `service.ts`
- [x] Owner layout + owner dashboard (`app/(os)/owner/page.tsx`)
- [x] Overview page + `lib/os/overview.ts`
- [x] Overview expiry/expired buckets off-by-one (a plan ending tomorrow landed in no bucket)
- [x] Reports data layer (`lib/os/reports.ts`)

## Members & lifecycle
- [x] `app/actions/members.ts` (admission, edit, freeze, renew, transfer, upgrade, delete/restore, join approvals)
- [x] Renew custom start/end dates now actually applied (staff-only)
- [x] Member detail page `app/(os)/owner/members/[id]` and `MemberActions.tsx`
- [x] `app/(os)/owner/members` list + `members/new` admission page
- [x] Member photo update flow fixed (imported a non-existent `db` export and wrote `photoUrl` to the members table instead of users)
- [ ] `components/os/members/*` remaining boards
- [x] `app/(os)/owner/members/new` admission page
- [x] `app/(os)/owner/batches`, `pt`, `classes` pages

## Billing & plans
- [x] `app/actions/billing.ts`, `app/actions/plans.ts`
- [x] `lib/os/billing.ts`, `lib/os/plans.ts`
- [x] Reports month keys wrong on the 1st of a month (UTC slice of local midnight)
- [x] Plan-wise revenue counted a phantom subscription for plans with none
- [x] Coupon duplicate check scoped to the gym (uniqueness is per gym)
- [x] Dues rows allocate invoice-level paid across installments (`listDues.balance`) - used by the dues page, billing tabs, owner dashboard, attention engine and copilot
- [x] Razorpay order / verify / webhook routes
- [x] `app/(os)/owner/billing`, `dues`, `cash-book`, invoice detail pages
- [x] `app/(os)/owner/history` page (payment dates now formatted in IST)
- [x] Receipt / invoice PDF routes

## Staff & HR
- [x] `app/actions/staff.ts`, `app/actions/staff-hr.ts`
- [x] `lib/os/staff.ts`
- [x] `lib/os/staff-hr.ts` core (payroll run, permissions, leave, advances, salary payments, payslip PDF data)
- [x] `app/(os)/owner/staff` list + `staff/[id]` profile page

## Leads / CRM / attention
- [x] `app/actions/leads.ts`, `lib/os/leads.ts`
- [x] Lead -> trial flow: unique member code + no duplicate member record
- [ ] `lib/os/lead-schema.ts` (protected - read only)
- [x] `app/(os)/owner/leads`, `attention`, `campaigns` pages
- [x] `lib/os/attention.ts`
- [ ] `lib/os/churn.ts`

## Settings / website / approvals
- [x] `app/actions/settings.ts`, `lib/os/settings.ts`
- [x] `app/(os)/owner/settings`, `website`, `approvals`, `apps`, `integrations` pages

## Attendance / gate / devices
- [x] `app/actions/attendance.ts`, `app/actions/memberGate.ts`, `app/actions/memberAccess.ts`
- [x] `lib/os/attendance.ts`, `lib/os/gatePin.ts`
- [x] `/api/v1/attendance/device`, `/api/v1/iclock/*`
- [x] `app/(os)/owner/attendance` + gate screen pages
- [x] `app/(os)/owner/history`, `progress` pages

## Ops / expenses / inventory / lockers / suppliers
- [x] `app/actions/expenses.ts`, `app/actions/inventory.ts`, `app/actions/documents.ts`
- [x] `lib/os/ops.ts` (chat, tasks, checklist, staff attendance, lockers, suppliers, purchases, cash book, refunds)
- [x] `app/actions/ops.ts` (member chat, tasks, staff self-punch, lockers, legacy sale, suppliers, purchase, cash book, refund)
- [x] `lib/os/expenses.ts`
- [x] Staff attendance day checks use the IST calendar day (was the DB timezone)
- [x] Cash expense creates today's cash-book row when none exists (was silently lost)
- [x] Locker assign validates the member belongs to the gym
- [ ] `lib/os/inventory.ts` (legacy inventory module)
- [x] `app/(os)/owner/expenses`, `inventory`, `lockers`, `suppliers`, `equipment` pages

## Messages / campaigns / notifications
- [x] `app/actions/messages.ts`, `lib/os/notifications.ts`, `lib/os/push.ts`
- [x] `app/(os)/owner/messages`, `notifications` pages

## Media / exports
- [x] `/api/v1/media/upload`
- [x] `/api/v1/export`, `/api/v1/reports/export`, `/api/v1/leads/export`, `/api/v1/attendance/export`
- [x] `/api/v1/invoices/[id]/pdf`, `/api/v1/payments/[id]/receipt`, `/api/v1/members/[id]/card-pdf`
- [ ] `/api/v1/members/export`, staff payslip PDF, store purchase/PO PDFs

## Store module (POS, orders, purchases, inventory)
- [x] Member-facing store flows (catalog, orders, pay, proof, cancel, wishlist, notify, reviews, coupons)
- [x] `lib/os/store/member-orders.ts`, `member-extras.ts`, `loyalty.ts`, `coupons.ts`
- [x] Member store Razorpay verify amount-binding
- [x] `lib/os/store/pos.ts`, `core.ts`, `inventory.ts`
- [x] `lib/os/store/products.ts`
- [x] POS discount-limit check measured against the pre-tax gross (exclusive GST let staff exceed their limit)
- [x] `lib/os/store/purchases.ts`, `expenses.ts`
- [x] Store cash expense creates today's cash-book row when none exists
- [x] PO receive credits the matching variant line (was matching by product only)
- [x] `app/actions/store.ts` (owner-side store actions)
- [x] `lib/os/store/api.ts` + `actor.ts` guard helpers
- [x] Money/stock-critical store routes (sales, returns, purchases, supplier payments, settings, approvals PIN, sync, product import/bulk/export, credit notes, invoice/share)
- [x] Variant delete blocked while it still has stock (route + product edit sync) - batches can no longer be orphaned
- [ ] Remaining store read/list routes
- [x] Store pages: dashboard, POS, orders, catalog, credit-notes, customers, expenses, inventory, products, purchases, reports, sales, settings, suppliers
- [x] Store detail pages: product new/edit, purchase new/detail/orders
- [ ] Store detail pages: sale detail/pending/returns, supplier detail, customer detail

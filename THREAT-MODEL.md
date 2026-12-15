# Threat model: THE FREAK GYM / FREAK OS
<!-- threat-model-format: 1 -->

## System
Multi-tenant gym-management SaaS (Next.js, Drizzle/Postgres, RLS via tenant context):
public marketing site with lead capture, an owner/staff CRM, a member web app
(also packaged as Android APK), a reception gate screen for attendance, and
device ingestion (HTTP bridge API + ZKTeco iclock push). AI diet/workout advice
comes from Google Gemini. One gym per tenant; data is scoped by gymId.
Tests and seed scripts do not ship. (assumed) Deployment: single Next.js server
process behind a public HTTPS origin; secrets only in server environment.

## Principals
- P1 Anonymous visitor: controls public form fields (lead/trial), URLs, headers. Trusted for: nothing.
- P2 Member: authenticated app user of one gym; controls own profile fields, chat messages, food/workout logs, photos for form-check, device location claims. Trusted for: own-gym, own-record data only.
- P3 Staff: receptionist/trainer/accountant with preset permissions; controls gate actions, collections, member edits within their gym. Trusted for: attendant operations, never revenue when hidden.
- P4 Owner: gym admin of one tenant; controls settings, plans, staff, prices. Trusted for: their gym's data only — never another gym's.
- P5 Other-tenant user: a member/staff/owner of a different gym. Controls: same as P2–P4 but for their own tenant. Trusted for: nothing in this tenant.
- P6 Attendance device/bridge: ZKTeco unit or gym-PC bridge; controls punch lines (PIN, timestamp, status) and its serial number claim. Trusted for: punches only when its SN matches the gym's configured device SN.
- P7 External providers: Razorpay (webhooks, payment callbacks), MSG91/Resend (OTP delivery), Gemini (model output treated as untrusted text). Trusted for: nothing without signature/format verification.

## Assets
- A1 Tenant data (members, payments, invoices, health/PAR-Q, attendance): cross-tenant read/write is a confidentiality+integrity breach.
- A2 Accounts and sessions: an attacker session as owner/staff of a victim gym is full tenant takeover.
- A3 Money path: invoice amounts, payment records, cash book; client-tampered amounts mean revenue loss or false paid status.
- A4 Attendance integrity: forged check-ins corrupt streaks/XP/reports and gate decisions.
- A5 Credentials and OTPs: OTP codes, passwords, PINs, device secret, SESSION_SECRET (signs sessions and QR tokens).
- A6 Member safety: AI diet/workout advice must never breach allergen hard-blocks or calorie floors (1200F/1500M).
- A7 Audit trail and exports: backups/CSV/PDF exports are bulk exfiltration paths.

## Wanted
- W1 Cross-tenant read/write through any route, export, PDF or action. Where: S2–S8. Why: tenant isolation is the core boundary of the product. (assumed)
- W2 Authentication bypass or privilege escalation (member→staff→owner, inactive/locked accounts still accepted). Where: S2, S5. Why: one bypass = tenant takeover. (assumed)
- W3 Payment tampering: client-influenced amount/invoice/member in online or manual collection, forged Razorpay callbacks. Where: S6. Why: direct revenue fraud. (assumed)
- W4 Attendance forgery or replay: forged/stale QR tokens, gate PIN brute force, device-push with wrong SN, dues-blocked members admitted. Where: S5. Why: attendance drives access, XP and reports. (assumed)
- W5 Stored script execution or unsafe content in other users' browsers (chat, notes, names, uploaded images/data URLs). Where: S3, S4, S8. Why: staff/owner browsers are high-value. (assumed)
- W6 AI advice breaching safety invariants (allergen match, below-floor calories) or prompt-driven data exfiltration in copilot context. Where: S7. Why: member physical safety. (assumed)

## Not wanted
- N1 Dev-only OTP display (`devCode`) in non-production builds. Reason: guarded by NODE_ENV checks in code; accepted for local development. Source: `app/actions/auth.ts` sendEmailOtp/sendPhoneOtp branches.
- N2 Location spoofing by a determined member (fake GPS) defeating the geo-fence. Reason: browser-reported location is client-claimed; accepted residual, receptionist visual check is the compensating control. Source: owner decision, gate-QR design.
- N3 Denial of service that needs an authenticated owner. Reason: owners can already stop their own tenant's service. Source: assumed.

## Validation
- V1 A finding names the principal, the request/inputs they control, and the handler path to the sink.
- V2 A tenant-isolation finding shows the missing or wrong gymId scope on the exact query/route, and names a second tenant's resource reached.
- V3 A payment finding shows a client-controlled value reaching the charged/recorded amount, or a callback accepted without valid signature/idempotency.
- V4 Repo checks: `npm test` (unit), `npx tsc --noEmit`, `npm run test:e2e`. Unit/diff review executes nothing; these settle disputes only.

## Surfaces
### S1 Public site and lead capture
- paths: `app/page.tsx`, `app/blog/**`, `app/privacy/**`, `app/terms/**`, `app/refund/**`, `app/tools/**`, `components/sections/**`, `components/home/**`, `components/ui/TrialModal.tsx`, `app/api/lead/**`
- reached by: P1
- input: lead form fields (name, phone, goal, message, honeypot), calculator inputs, URL params
- invariants:
  - I1 Lead submissions persist only server-side and success is reported only when persisted. Enforced: `app/api/lead/route.ts` `POST`
  - I2 Public pricing is server-fetched plan data, not client-editable. Enforced: `lib/os/public-plans.ts` `getPublicPlans`
- sinks: DB insert into leads, outbound webhook fetch

### S2 Authentication and sessions
- paths: `app/actions/auth.ts`, `app/api/v1/auth/**`, `lib/auth/**`, `app/(auth)/**`, `components/auth/**`
- reached by: P1, P2, P3, P4
- input: email/password, phone/email OTP codes, reset codes, gym join codes
- invariants:
  - I1 OTPs are hashed at rest, expire in 10 minutes, cap attempts, and are consumed on use. Enforced: `lib/auth/otp.ts` `checkOtp`
  - I2 Passwords and PINs are scrypt-hashed, never stored in plaintext. Enforced: `lib/auth/password.ts` `hashPassword`
  - I3 Session cookies are signed and server-side sessions can be revoked; inactive users cannot sign in. Enforced: `lib/auth/session.ts` `createSession`, `app/actions/auth.ts` login paths
  - I4 Demo login is off in production unless explicitly enabled. Enforced: `lib/auth/session.ts` `demoLoginEnabled`
- sinks: session creation, credential verification, account creation, password reset

### S3 Owner CRM
- paths: `app/(os)/owner/**`, `components/os/**`, `app/actions/members.ts`, `app/actions/billing.ts`, `app/actions/staff.ts`, `app/actions/ops.ts`, `app/actions/classes.ts`, `app/actions/settings.ts`
- reached by: P3, P4
- input: member forms, payments, plans, staff presets, settings, imports (CSV)
- invariants:
  - I1 Every query is tenant-scoped by gymId inside `withTenant`. Enforced: `lib/db/client.ts` `withTenant`
  - I2 Staff actions require the preset permission, not just any login. Enforced: `lib/auth/session.ts` `requirePermission`
  - I3 Revenue visibility follows the staff permission set. Enforced: `lib/auth/permissions.ts` `permissionsForStaff`
- sinks: DB writes across members/billing/staff/inventory, CSV import, audit log writes

### S4 Member app
- paths: `app/member/**`, `components/os/member/**`, `app/actions/coaching.ts`, `app/actions/profile.ts`, `app/actions/membership.ts`, `app/actions/memberGate.ts`, `app/actions/memberAccess.ts`
- reached by: P2
- input: food/workspace logs, chat text, photos, profile fields, PINs, location claims
- invariants:
  - I1 A member can only read/write records resolved from their own session memberId. Enforced: `lib/os/members.ts` `getMemberIdByUserId` callers in `app/actions/coaching.ts` `memberContext`
  - I2 Member PDF/invoice access is limited to their own invoices. Enforced: `app/api/v1/invoices/[id]/pdf/route.ts` `GET`
  - I3 Check-in PINs lock after the configured wrong attempts and reset only on correct entry or owner reset. Enforced: `lib/os/attendance.ts` `verifyMemberPin`
- sinks: DB writes (logs, metrics, chat, profile), session-authenticated actions

### S5 Attendance gate and devices
- paths: `app/actions/gate.ts`, `app/actions/attendance.ts`, `lib/os/attendance.ts`, `lib/os/qr.ts`, `lib/os/gatePin.ts`, `lib/os/geo.ts`, `app/api/v1/attendance/**`, `app/api/v1/iclock/**`, `components/os/attendance/**`
- reached by: P2, P3, P6
- input: scanned QR tokens (member + gate), card numbers, PINs, device punch lines, device serials, GPS coordinates
- invariants:
  - I1 QR tokens are HMAC-signed, short-window, and verified against the gym's window. Enforced: `lib/os/qr.ts` `verifyQrToken`, `lib/os/gatePin.ts` `verifyGateQrToken`
  - I2 Gate decisions deny blocked/cancelled/expired members regardless of scan method. Enforced: `lib/os/attendance.ts` `checkInMember`
  - I3 Device pushes are accepted only from the gym's configured serial with biometric attendance enabled. Enforced: `app/api/v1/iclock/cdata/route.ts` `gymByDeviceSn`, `app/api/v1/attendance/device/route.ts` `POST`
  - I4 Duplicate punches inside the configured window are rejected. Enforced: `lib/os/attendance.ts` `checkInMember`
- sinks: attendance inserts, checkout updates, gate allow/deny decisions

### S6 Payments
- paths: `app/api/v1/member/pay/**`, `app/api/v1/razorpay/**`, `lib/os/razorpay.ts`, `lib/os/billing.ts`, `app/(os)/owner/billing/**`
- reached by: P2, P3, P4, P7
- input: order/invoice references, Razorpay callback signatures, collect amounts/modes
- invariants:
  - I1 Payable invoice, amount and member are resolved server-side from the session, never from the client. Enforced: `lib/os/billing.ts` `getMemberPayableInvoice`, `app/api/v1/member/pay/route.ts` `POST`
  - I2 Razorpay webhooks are HMAC-verified and idempotent per transaction. Enforced: `lib/os/razorpay.ts` `verifyAndRecordPayment`
  - I3 Manual collection cannot exceed the invoice's remaining balance. Enforced: `lib/os/billing.ts` `recordPayment`
- sinks: payment inserts, invoice status transitions, cash-book updates, subscription activation

### S7 AI features
- paths: `app/api/v1/ai/**`, `lib/os/gemini.ts`, `lib/os/coaching.ts`, `lib/os/workout.ts`, `lib/os/nutrition.ts`
- reached by: P2, P4
- input: prompts, food photos/descriptions, form-check photos, member profile context
- invariants:
  - I1 Calorie targets never go below 1200 (F) / 1500 (M). Enforced: `lib/os/nutrition.ts` `calculateTargets`, `lib/os/tdee.ts` `calorieFloor`
  - I2 Allergen matches are a hard block with no fallback. Enforced: `lib/os/coaching.ts` (allergy hard-block in plan generation)
  - I3 Copilot receives only server-side aggregates for the caller's gym. Enforced: `app/api/v1/ai/copilot/route.ts` `POST`
- sinks: Gemini API calls, diet/workout plan persistence, member-facing advice text

### S8 Exports, files and backups
- paths: `app/api/v1/invoices/**`, `app/api/v1/members/**`, `app/api/v1/reports/**`, `app/api/v1/export/**`, `app/api/v1/leads/**`, `lib/os/pdf.tsx`, `lib/os/csv.ts`
- reached by: P3, P4, P2 (own invoice only)
- input: report filter parameters, export kind/format selects
- invariants:
  - I1 Exports are tenant-scoped and permission-gated like their pages. Enforced: `app/api/v1/export/route.ts` GET handlers per route file
  - I2 Uploaded document images are stored as data URLs and rendered only as images. Enforced: `components/os/members/MemberDocForm.tsx` `onFile`, `components/os/website/WebsiteEditor.tsx` `handleImageUpload`
- sinks: file downloads (CSV/PDF/JSON), database reads in bulk

## Global invariants
- G1 Every data query runs inside the tenant transaction context. Enforced: `lib/db/client.ts` `withTenant`
- G2 Secrets (SESSION_SECRET, GEMINI_API_KEY, Razorpay/MSG91/Resend/device secrets) are server-env only; public env vars carry no secrets. Enforced: `lib/auth/session.ts` `tokenSecret` consumers, `app/(os)/owner/integrations/page.tsx` status-only display
- G3 Content-Security-Policy and security headers are set centrally. Enforced: `next.config.ts` `headers`

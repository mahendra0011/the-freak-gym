# FREAK OS — 100% Completion TODO

Legend: `[ ]` pending · `[~]` in progress · `[x]` done

## P0 — Safety & correctness
- [x] Gemini model → `gemini-flash-latest` (retired `gemini-2.0-flash` was 404)
- [x] AI route: auth, per-user rate limit, prompt size cap, 20s timeout, safe errors
- [x] AI route: pass member goal/calories/allergies into the system prompt
- [x] Diet generator: allergen hard-block + condition-aware filtering + budget filter
- [x] Diet generator: macro-aware meal picking (protein-first) and grocery/swap helpers
- [x] `.env.example` scrubbed of real secrets + `GEMINI_API_KEY`, Razorpay, WhatsApp vars documented

## P1 — Real owner pages (remove "In build" placeholders)
- [x] Batches, Dues, Cash Book, Suppliers, Equipment, Lockers, PT
- [x] Diet Plans, Workout Plans, Exercise Library, Food Database
- [x] Audit Log, Referrals, Challenges, Progress, Retention, Churn Risk
- [x] AI Copilot, Campaigns, Website, Integrations, Help, Form Checks

## P1 — Member app
- [x] Diet page (today's approved plan + food logging)
- [x] Workout page (today's session + set logging)
- [x] Progress page (weight trend, measurements, PRs; honors kg/lb preference)
- [x] Onboarding save (real server action, no fake submit)
- [x] Member nav updated to all screens
- [x] Classes & PT page (booking, waitlist, cancel)
- [x] Owner ⇄ member chat page (real thread, auto-refresh)
- [x] Challenges & XP page (level, badges, 30-day leaderboard)
- [x] In-app notification center + unread badge (diet approval, trainer reply)
- [x] Preferences (kg/lb, language) + self-service account deletion (DPDP)
- [x] AI food logging — photo (Gemini vision), voice (Web Speech), and text description
- [x] Owner member notes editor + upcoming birthdays + duplicate suspects
- [x] Adaptive TDEE (energy-balance) on Progress page — maintenance estimate, capped ±15% adjust, calorie floors
- [x] Exercise library 28 → 90, food DB 30 → 100 (ensureSeeds now idempotent-by-name)
- [x] 20 signature workout programs on member Workout page (goal/level filters, weekly splits)
- [x] AI form-check — exercise photo → Gemini vision form score + fix/safety cues

## P2 — Data & operations
- [x] Demo data seeder (plans, members, subs, invoices, payments, attendance, leads, inventory)
- [x] `npm run db:seed` remains idempotent
- [x] Error/empty states on every module (no fake numbers masquerading as live)

## P2 — Quality
- [x] Pure-logic test suite with Node's built-in test runner (`npm test`)
- [x] TypeScript build passes
- [x] Approvals page is now DB-backed (pending AI diet plans → approve/reject → notifies member)
- [ ] Provider keys (WhatsApp/SMS/Razorpay/web-push) — requires external accounts (user-side)
- [x] Final phase:
  - [x] Offline-first PWA (manifest + service worker + offline page, installable)
  - [x] Hindi / Hinglish i18n (member chrome + key screens via saved language preference; owner panel stays English)
  - [x] Wearable sync — health_samples table (migration 0003) + import API + member page (steps/heart-rate/sleep/calories)
  - [x] Content scale-out — 674 exercises, 552 foods (programmatic seed expansion, idempotent-by-name)
  - [x] Video form-check — multi-frame Gemini review
  - [x] Final verification: tsc + build + tests (26/26) + migration applied

## GymBook (AppTrail) benchmark audit — 2026-12-14
- [x] Member trash / restore (soft delete, migration 0004)
- [x] Membership card designs: Modern / Classic / Bold + WhatsApp & email share
- [x] Biometric device attendance API (`/api/v1/attendance/device`, `DEVICE_SYNC_SECRET`, expiry auto-block)
- [x] Real Excel exports (.xlsx) — leads, members, reports via `?format=xlsx`
- [x] One-tap Call / WhatsApp buttons in members table
- [x] Currency setting (~180 codes via Intl, default INR; amounts stay INR in v1)
- [ ] Actual SMS/WhatsApp sending + Razorpay live — external accounts/keys only (MSG91 OTP sender + Web Push VAPID now implemented; push needs no account)
- [x] Web Push notifications — VAPID keys generated, subscription API + SW push handler + profile toggle
- [x] MSG91 OTP sender (Flow API) — activates when MSG91_AUTH_KEY + FLOW_ID set, dev fallback otherwise
- [x] Currency display — formatMoney + invoice PDF uses gym currency
- [x] Member languages expanded: en/hi/hinglish + pa/mr/gu/ta
- [ ] Full 14-language owner UI + 250-currency display conversion — member app has 7 languages, ~180 currency codes selectable (amounts INR in v1)


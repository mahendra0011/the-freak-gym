# Member App TODO (sections 4-7 follow-up)

Tracks the remaining member-app gaps after the first pass (migrations 0023) and the
community/cardio follow-up (migration 0024).

## Community
- [x] Leaderboard opt-in toggle for members (`member_goals.community_opt_in`)
- [x] Friends: search by name / member code, send request, accept / decline, remove
- [x] Friends feed: share an update (post) visible to friends only, delete own post
- [x] Friend activity: this-week visits and PRs for accepted friends
- [x] Challenge join / leave with participant counts (`challenge_participants`)

## Unified inbox
- [x] Reusable `AiCoachPanel` component (extracted from `/member/ai-coach`)
- [x] `/member/inbox` with tabs: Gym chat (trainer/owner) + AI Coach
- [x] Links from chat / AI coach pages and sidebar nav entry

## Workout
- [x] Stored per-exercise instructions backfilled into `exercises.instructions`
- [x] Exercise alternatives (same muscle, similar equipment/difficulty) shown in library
- [x] Set types: warm-up, normal, drop set, superset (`workout_sets.set_type`, PR skips warm-ups)
- [x] Offline set queue (localStorage) synced automatically when back online
- [x] Cardio tracking: GPS run / cycle / walk tracker + manual log (`cardio_sessions`)
- [x] Recent cardio history on the workout page

## Ops / verification
- [x] Migration `0024_community_and_cardio.sql` + RLS policies
- [x] Unit tests for cardio math, haversine, exercise instructions
- [ ] `tsc`, `npm test`, `npm run build`, live E2E (two members: friends, feed, challenges, leaderboard, cardio, inbox)
- [ ] Clean temp scripts/data, leave changes uncommitted

## Unique features (wellness engine, migration 0025)

- [x] Adaptive TDEE: auto recalculation when a target is 14+ days old (`lib/os/coaching.ts`)
- [x] Thali Scanner: photo to macros with editable portions + learned `thali_corrections`
- [x] Gym-Synced Diet: daily macros adapt to legs / push / pull / cardio / rest day + fasting mode
- [x] Churn Predictor + Rescue: risk view, reasons, and WhatsApp win-back with free PT session offer
- [x] AI Coach 24x7: English or Hindi only (no Hinglish), live member context, safety and crash-diet guardrails
- [x] Voice Workout Coach: browser speech input + spoken cues on `/member/workout`
- [x] Streaks, XP, 16 badges, levels, and monthly challenge templates (Plank-off + 10K Steps)
- [x] Transformation Timeline + Auto Reel: progress photos/weight timeline, canvas WebM reel, gym watermark
- [x] Body Scan: front/side photo estimate with body-fat range and saved history
- [x] Wearable / Health Sync: provider connection records + CSV/JSON import endpoint (import mode; real OAuth needs provider credentials)
- [x] Recovery Score: sleep, HRV, resting HR, soreness, stress, mood, hard sets in 48h + training advice
- [x] Injury Mode: phased schedule, physio list, red flags, contraindicated exercise swaps on workout page
- [x] Owner Approval + medical "Review needed": flagged health reports notify owner and enter review queue
- [x] Owner Copilot briefs: batched member signals + AI headline/action polish (owner/staff only)
- [x] Multi-language: 8 native-script dictionaries (en, hi, pa, mr, gu, ta, te, bn); Hinglish removed
- [x] Fasting Planner: Navratri, Ekadashi, Ramzan, Karva Chauth with safe calorie floor and meal ideas
- [x] Mood / Habit Tracker + AI correlations on the wellness hub
- [x] Health Report Reader: parsed markers, deterministic out-of-range flags, plain-language summary

### Verification (unique features)
- [x] Migration `0025_wellness_engine.sql` applied; RLS appended to `lib/db/rls.sql` and applied
- [x] Unit tests for recovery, gym-synced diet, fasting, injury mode, gamification (`npm test`)
- [x] `tsc`, `npm run build` pass
- [x] Live E2E: member wellness tabs, diet, workout, progress, wearables, challenges, AI coach (en/hi/guardrail), owner brief, flagged health report queue, thali/body-scan graceful errors
- [x] Temp live scripts removed after verification

## Member-side bug hunt (manual line-by-line audit)

Fixed after reading the full files (no scripted scanning):
- [x] Thali Scanner learning loop: the AI estimate was never snapshotted, so `predicted` and `corrected` were identical and no correction was ever saved. Client now sends the AI snapshot; the server rounds both sides before diffing and never fails a logged meal because the learning write failed.
- [x] Voice Coach: when the rest timer reached zero it announced the same set again instead of moving on. Rest-end now advances like "Next", and Start resumes the cue actually displayed.
- [x] Wearable CSV/JSON import: fallback date parsing used `toISOString()`, shifting dates one day back in IST. `lib/os/health-import.ts` now formats local calendar fields (with unit tests); last-sync label is IST.
- [x] One-tap check-in API inserted attendance directly, bypassing plan expiry, trial approval, block/cancel, dues auto-block and the duplicate open-session guard. It now uses `checkInMember` with the same rules as the gate.
- [x] Attendance history dates were sliced from UTC (previous day before 05:30 IST); now IST.
- [x] Body measurements could create duplicate rows per day; `recordMetric` now merges into today's row (keeping photos).
- [x] Adaptive TDEE updated an arbitrary `nutrition_targets` row when history existed; now updates the latest row by `valid_from` / `created_at`.
- [x] Member store Razorpay verify trusted a valid signature without checking the charged amount; the credited amount is now capped to the Razorpay order amount and the outstanding balance.
- [x] Progress photos panel hid all photo types when the selected type was empty (and could render an undefined image); tabs now use all photos and the grid is guarded.
- [x] Recovery score could read future-dated wearable samples; query is bounded to today.
- [x] Fasting save silently no-op'd without an onboarding row; it now returns an error and the UI reverts the optimistic choice.
- [x] Self-signup member code used `count+1` (collides after gaps); it now uses the serialized `nextMemberCode`.
- [x] Copy fixes: "Copy last logged meal" now copies the last meal, barcode message matches the 6-14 digit check.
- [x] Nutrition target reads and adaptive updates always use the latest row (`valid_from`, then `created_at`) instead of an arbitrary one.
- [x] Dashboard recent-visits list formats the date in IST (shared `istDate` helper) instead of slicing UTC.
- [x] Classes: "Waitlist" is only shown for today's seat count (the server decides for other dates), and completed bookings no longer offer Cancel.
- [x] Store orders: proof submission and cancellation run the reservation timeout sweep first, so an expired order cannot be kept alive.

Verification: `npm test` 85/85 pass, `npx tsc --noEmit` clean, guarded `npm run build` passes. Changes left uncommitted.

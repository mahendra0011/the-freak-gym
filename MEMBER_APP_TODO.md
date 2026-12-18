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

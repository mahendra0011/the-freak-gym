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

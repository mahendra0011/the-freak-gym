# Member App TODO (sections 4–7 follow-up)

Tracks the remaining member-app gaps after the first pass (migrations 0023).

## Community
- [ ] Leaderboard opt-in toggle for members (`member_goals.community_opt_in`)
- [ ] Friends: search by name / member code, send request, accept / decline, remove
- [ ] Friends feed: share an update (post) visible to friends only, delete own post
- [ ] Friend activity: this-week visits and PRs for accepted friends
- [ ] Challenge join / leave with participant counts (`challenge_participants`)

## Unified inbox
- [ ] Reusable `AiCoachPanel` component (extracted from `/member/ai-coach`)
- [ ] `/member/inbox` with tabs: Gym chat (trainer/owner) + AI Coach
- [ ] Links from chat / AI coach pages and sidebar nav entry

## Workout
- [ ] Stored per-exercise instructions backfilled into `exercises.instructions`
- [ ] Exercise alternatives (same muscle, similar equipment/difficulty) shown in library
- [ ] Set types: warm-up, normal, drop set, superset (`workout_sets.set_type`, PR skips warm-ups)
- [ ] Offline set queue (localStorage) synced automatically when back online
- [ ] Cardio tracking: GPS run / cycle / walk tracker + manual log (`cardio_sessions`)
- [ ] Recent cardio history on the workout page

## Ops / verification
- [ ] Migration `0024_community_and_cardio.sql` + RLS policies
- [ ] Unit tests for cardio math, haversine, exercise instructions
- [ ] `tsc`, `npm test`, `npm run build`, live E2E (two members: friends, feed, challenges, leaderboard, cardio, inbox)
- [ ] Clean temp scripts/data, leave changes uncommitted

/**
 * Gamification helpers (pure, client-safe): XP breakdown, levels, streaks,
 * badges and the templates for automatic monthly gym challenges.
 */

export type LevelInfo = { name: string; min: number; next: { name: string; min: number } | null; pct: number; index: number };

export const LEVELS = [
  { name: "Rookie", min: 0 },
  { name: "Regular", min: 500 },
  { name: "Beast", min: 1500 },
  { name: "Freak", min: 3000 },
  { name: "Legend", min: 6000 },
] as const;

export function levelForXp(xp: number): LevelInfo {
  const safe = Math.max(0, Math.round(Number(xp) || 0));
  let index = 0;
  for (let i = 0; i < LEVELS.length; i++) {
    if (safe >= LEVELS[i].min) index = i;
  }
  const current = LEVELS[index];
  const nextRaw = LEVELS[index + 1] ?? null;
  const pct = nextRaw
    ? Math.min(100, Math.round(((safe - current.min) / (nextRaw.min - current.min)) * 100))
    : 100;
  return {
    name: current.name,
    min: current.min,
    next: nextRaw ? { name: nextRaw.name, min: nextRaw.min } : null,
    pct,
    index,
  };
}

/** Count consecutive active days ending today (or yesterday if today is not logged yet). */
export function computeStreak(dates: string[], today: string, shiftDay: (iso: string, delta: number) => string): number {
  const set = new Set(dates);
  let cursor = today;
  if (!set.has(cursor)) cursor = shiftDay(cursor, -1);
  let streak = 0;
  while (set.has(cursor)) {
    streak++;
    cursor = shiftDay(cursor, -1);
  }
  return streak;
}

export type XpStats = {
  /** Distinct days with a gym visit. */
  attendanceDays: number;
  /** Distinct days with a logged workout set. */
  workoutDays: number;
  /** Distinct days with a food log. */
  foodLogDays: number;
  /** Distinct days with a cardio session. */
  cardioDays: number;
  /** Distinct days with a wellness check-in. */
  wellnessDays: number;
  /** Working sets that set a new PR. */
  prCount: number;
  /** Challenges joined (any status). */
  challengeJoins: number;
  /** Community posts shared. */
  posts: number;
  /** Workout sets logged (non-warm-up). */
  workingSets: number;
};

export const XP_RULES = {
  visit: 15,
  workoutDay: 20,
  foodLogDay: 10,
  cardioDay: 15,
  wellnessDay: 10,
  workingSet: 2,
  pr: 25,
  challengeJoin: 20,
  post: 10,
};

export function computeXp(stats: XpStats): { total: number; breakdown: { label: string; xp: number }[] } {
  const breakdown = [
    { label: `Gym visits (${stats.attendanceDays} x ${XP_RULES.visit})`, xp: stats.attendanceDays * XP_RULES.visit },
    { label: `Workout days (${stats.workoutDays} x ${XP_RULES.workoutDay})`, xp: stats.workoutDays * XP_RULES.workoutDay },
    { label: `Working sets (${stats.workingSets} x ${XP_RULES.workingSet})`, xp: stats.workingSets * XP_RULES.workingSet },
    { label: `Personal records (${stats.prCount} x ${XP_RULES.pr})`, xp: stats.prCount * XP_RULES.pr },
    { label: `Food log days (${stats.foodLogDays} x ${XP_RULES.foodLogDay})`, xp: stats.foodLogDays * XP_RULES.foodLogDay },
    { label: `Cardio days (${stats.cardioDays} x ${XP_RULES.cardioDay})`, xp: stats.cardioDays * XP_RULES.cardioDay },
    { label: `Wellness check-ins (${stats.wellnessDays} x ${XP_RULES.wellnessDay})`, xp: stats.wellnessDays * XP_RULES.wellnessDay },
    { label: `Challenges joined (${stats.challengeJoins} x ${XP_RULES.challengeJoin})`, xp: stats.challengeJoins * XP_RULES.challengeJoin },
    { label: `Community posts (${stats.posts} x ${XP_RULES.post})`, xp: stats.posts * XP_RULES.post },
  ];
  const total = breakdown.reduce((a, b) => a + b.xp, 0);
  return { total, breakdown };
}

export type BadgeStats = {
  xp: number;
  streakDays: number;
  visitsThisMonth: number;
  attendanceDays: number;
  workingSets: number;
  prCount: number;
  challengeJoins: number;
  wellnessDays: number;
  maxSteps: number;
  plankTotalSec: number;
  cardioDays: number;
};

export type BadgeDef = { id: string; label: string; hint: string; earned: (s: BadgeStats) => boolean };

export const BADGES: BadgeDef[] = [
  { id: "first_step", label: "First Step", hint: "Earn your first XP", earned: (s) => s.xp > 0 },
  { id: "first_workout", label: "Iron Starter", hint: "Log your first working set", earned: (s) => s.workingSets >= 1 },
  { id: "first_pr", label: "PR Opener", hint: "Set your first personal record", earned: (s) => s.prCount >= 1 },
  { id: "pr_hunter", label: "PR Hunter", hint: "5 personal records", earned: (s) => s.prCount >= 5 },
  { id: "streak_3", label: "On a Roll", hint: "3-day active streak", earned: (s) => s.streakDays >= 3 },
  { id: "streak_7", label: "7-Day Streak", hint: "7 days active in a row", earned: (s) => s.streakDays >= 7 },
  { id: "streak_30", label: "Unbreakable", hint: "30-day active streak", earned: (s) => s.streakDays >= 30 },
  { id: "visits_8", label: "Half Century", hint: "8+ gym visits this month", earned: (s) => s.visitsThisMonth >= 8 },
  { id: "visits_16", label: "Consistency King", hint: "16+ gym visits this month", earned: (s) => s.visitsThisMonth >= 16 },
  { id: "checkin_25", label: "Wellness Habit", hint: "25 daily check-ins", earned: (s) => s.wellnessDays >= 25 },
  { id: "steps_10k", label: "10K Club", hint: "10,000+ steps in a day", earned: (s) => s.maxSteps >= 10000 },
  { id: "plank_5", label: "Plank Warrior", hint: "Hold a 5-minute total plank in a month", earned: (s) => s.plankTotalSec >= 300 },
  { id: "challenger", label: "Challenger", hint: "Join a gym challenge", earned: (s) => s.challengeJoins >= 1 },
  { id: "cardio_5", label: "Road Runner", hint: "5 cardio days logged", earned: (s) => s.cardioDays >= 5 },
  { id: "beast", label: "Beast Mode", hint: "Reach level Beast (1500 XP)", earned: (s) => s.xp >= 1500 },
  { id: "freak", label: "Freak Legend", hint: "Reach level Legend (6000 XP)", earned: (s) => s.xp >= 6000 },
];

export function computeBadges(stats: BadgeStats): { id: string; label: string; hint: string; earned: boolean }[] {
  return BADGES.map((b) => ({ id: b.id, label: b.label, hint: b.hint, earned: b.earned(stats) }));
}

/** First and last day (YYYY-MM-DD) of the month containing `isoDate`. */
export function monthRange(isoDate: string): { start: string; end: string; label: string } {
  const [y, m] = isoDate.split("-").map((n) => parseInt(n, 10));
  const first = new Date(Date.UTC(y, m - 1, 1));
  const last = new Date(Date.UTC(y, m, 0));
  const start = first.toISOString().slice(0, 10);
  const end = last.toISOString().slice(0, 10);
  const label = first.toLocaleString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  return { start, end, label };
}

export type MonthlyChallengeTemplate = {
  title: string;
  description: string;
  /** visits | prs | steps | plank */
  metric: string;
  startsOn: string;
  endsOn: string;
};

/** Monthly gym challenges created automatically for every gym. */
export function monthlyChallengeTemplates(todayISO: string): MonthlyChallengeTemplate[] {
  const { start, end, label } = monthRange(todayISO);
  return [
    {
      title: `Plank-off - ${label}`,
      description: "Hold your planks and log the seconds in your daily wellness check-in. Most total plank seconds this month wins.",
      metric: "plank",
      startsOn: start,
      endsOn: end,
    },
    {
      title: `10K Steps Challenge - ${label}`,
      description: "Sync or import your daily steps. Most total steps this month wins.",
      metric: "steps",
      startsOn: start,
      endsOn: end,
    },
  ];
}

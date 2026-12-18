/**
 * Mood / habit correlation insights (pure, client-safe).
 * Looks at the member's own recent daily check-ins and reports plain-English
 * patterns: e.g. "On days you slept under 6.5 h, cravings averaged 40% higher."
 */

export type MoodLogLike = {
  date: string;
  sleepHours: number | null;
  stress: number | null;
  mood: number | null;
  cravings: number | null;
  soreness?: number | null;
};

export type MoodInsight = { id: string; text: string; tone: "positive" | "warning" | "neutral" };

function avg(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}

function pctHigher(base: number, other: number): number {
  if (base <= 0) return 0;
  return Math.round(((other - base) / base) * 100);
}

export function computeMoodInsights(logs: MoodLogLike[]): {
  insights: MoodInsight[];
  avgMood: number | null;
  avgSleep: number | null;
  avgStress: number | null;
} {
  const insights: MoodInsight[] = [];
  const withSleep = logs.filter((l) => l.sleepHours != null);
  const shortSleep = withSleep.filter((l) => Number(l.sleepHours) < 6.5);
  const okSleep = withSleep.filter((l) => Number(l.sleepHours) >= 6.5);

  const cravingsShort = shortSleep.map((l) => l.cravings).filter((v): v is number => v != null);
  const cravingsOk = okSleep.map((l) => l.cravings).filter((v): v is number => v != null);
  if (cravingsShort.length >= 2 && cravingsOk.length >= 2) {
    const a = avg(cravingsOk) as number;
    const b = avg(cravingsShort) as number;
    const diff = pctHigher(a, b);
    if (Math.abs(diff) >= 10) {
      insights.push({
        id: "sleep-cravings",
        tone: diff > 0 ? "warning" : "positive",
        text:
          diff > 0
            ? `On days you slept under 6.5 h, cravings were ${diff}% higher on average. Protecting sleep is your easiest craving fix.`
            : `On days you slept under 6.5 h, cravings were ${Math.abs(diff)}% lower than usual. Keep watching how sleep affects you.`,
      });
    }
  }

  const stressCravingsHigh = logs.filter((l) => (l.stress ?? 0) >= 4 && l.cravings != null).map((l) => l.cravings as number);
  const stressCravingsLow = logs.filter((l) => (l.stress ?? 6) <= 2 && l.cravings != null).map((l) => l.cravings as number);
  if (stressCravingsHigh.length >= 2 && stressCravingsLow.length >= 2) {
    const a = avg(stressCravingsLow) as number;
    const b = avg(stressCravingsHigh) as number;
    const diff = pctHigher(a, b);
    if (diff >= 10) {
      insights.push({
        id: "stress-cravings",
        tone: "warning",
        text: `High-stress days (4/5 or more) came with ${diff}% higher cravings. Plan a 5-minute walk or breathing break before meals on those days.`,
      });
    }
  }

  const moodShort = shortSleep.map((l) => l.mood).filter((v): v is number => v != null);
  const moodOk = okSleep.map((l) => l.mood).filter((v): v is number => v != null);
  if (moodShort.length >= 2 && moodOk.length >= 2) {
    const a = avg(moodOk) as number;
    const b = avg(moodShort) as number;
    if (a - b >= 0.5) {
      insights.push({
        id: "sleep-mood",
        tone: "warning",
        text: `Your mood averaged ${b}/5 after short sleep versus ${a}/5 after 6.5+ h. Sleep is clearly linked to how you feel.`,
      });
    }
  }

  const moodHighStress = logs.filter((l) => (l.stress ?? 0) >= 4 && l.mood != null).map((l) => l.mood as number);
  const moodLowStress = logs.filter((l) => (l.stress ?? 6) <= 2 && l.mood != null).map((l) => l.mood as number);
  if (moodHighStress.length >= 2 && moodLowStress.length >= 2) {
    const a = avg(moodLowStress) as number;
    const b = avg(moodHighStress) as number;
    if (a - b >= 0.5) {
      insights.push({
        id: "stress-mood",
        tone: "warning",
        text: `Mood was ${b}/5 on high-stress days versus ${a}/5 on calm days. A short daily wind-down routine should help.`,
      });
    }
  }

  const soreness = logs.map((l) => l.soreness).filter((v): v is number => v != null);
  const avgSoreness = avg(soreness);
  if (avgSoreness != null && avgSoreness >= 4) {
    insights.push({
      id: "soreness",
      tone: "warning",
      text: `You have been very sore on average (${avgSoreness}/5) this month. Add a rest day or lower volume for a week.`,
    });
  }

  if (logs.length < 4 && insights.length === 0) {
    insights.push({
      id: "more-data",
      tone: "neutral",
      text: "Log a few more daily check-ins (4+ days) and the app will start showing your personal sleep, stress and craving patterns.",
    });
  }

  return {
    insights,
    avgMood: avg(logs.map((l) => l.mood).filter((v): v is number => v != null)),
    avgSleep: avg(withSleep.map((l) => Number(l.sleepHours))),
    avgStress: avg(logs.map((l) => l.stress).filter((v): v is number => v != null)),
  };
}

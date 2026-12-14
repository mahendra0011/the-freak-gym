/** Pure wearable-summary helpers (no DB imports — unit-testable). */

export type HealthSampleRow = {
  date: string;
  source: string;
  steps: number | null;
  activeKcal: number | null;
  restingHr: number | null;
  sleepHours: number | null;
  distanceKm: number | null;
};

export type HealthSummary = {
  days: number;
  avgSteps: number | null;
  avgSleep: number | null;
  avgRestingHr: number | null;
  totalActiveKcal: number | null;
  latest: HealthSampleRow | null;
};

export function summarizeHealth(rows: HealthSampleRow[]): HealthSummary {
  const avg = (vals: (number | null)[]) => {
    const xs = vals.filter((v): v is number => v != null);
    return xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null;
  };
  const actives = rows.map((r) => r.activeKcal).filter((v): v is number => v != null);
  return {
    days: rows.length,
    avgSteps: avg(rows.map((r) => r.steps)),
    avgSleep: avg(rows.map((r) => r.sleepHours)),
    avgRestingHr: avg(rows.map((r) => r.restingHr)),
    totalActiveKcal: actives.length ? actives.reduce((a, b) => a + b, 0) : null,
    latest: rows.length ? rows[rows.length - 1] : null,
  };
}

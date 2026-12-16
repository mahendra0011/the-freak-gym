import { and, asc, eq, gte } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import { healthSamples } from "@/lib/db/schema";
import type { HealthSampleRow } from "./wearables-summary";
import { saveHealthSampleDoc } from "./mongo";

export type { HealthSampleRow, HealthSummary } from "./wearables-summary";
export { summarizeHealth } from "./wearables-summary";

export type HealthSampleInput = {
  date: string; // YYYY-MM-DD
  source?: string;
  steps?: number | null;
  activeKcal?: number | null;
  restingHr?: number | null;
  sleepHours?: number | null;
  distanceKm?: number | null;
};

const SOURCES = ["manual", "apple_health", "health_connect", "garmin", "fitbit", "csv", "api"];

function clampInt(v: number | null | undefined, min: number, max: number): number | null {
  if (v == null || !Number.isFinite(v)) return null;
  return Math.max(min, Math.min(max, Math.round(v)));
}

function clampNum(v: number | null | undefined, min: number, max: number): number | null {
  if (v == null || !Number.isFinite(v)) return null;
  return Math.round(Math.max(min, Math.min(max, v)) * 100) / 100;
}

/** Upsert one day's wearable sample (latest source wins per field-set). */
export async function importHealthSample(
  gymId: string,
  memberId: string,
  input: HealthSampleInput
): Promise<void> {
  const date = input.date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Invalid date");
  const source = SOURCES.includes(input.source ?? "") ? (input.source as string) : "api";

  const values = {
    steps: clampInt(input.steps, 0, 200000),
    activeKcal: clampInt(input.activeKcal, 0, 10000),
    restingHr: clampInt(input.restingHr, 20, 220),
    sleepHours: clampNum(input.sleepHours, 0, 24),
    distanceKm: clampNum(input.distanceKm, 0, 500),
  };
  if (
    values.steps == null &&
    values.activeKcal == null &&
    values.restingHr == null &&
    values.sleepHours == null &&
    values.distanceKm == null
  ) {
    throw new Error("No health metric found");
  }

  await withTenant(gymId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(healthSamples)
      .where(and(eq(healthSamples.memberId, memberId), eq(healthSamples.date, date)))
      .limit(1);
    if (existing) {
      await tx
        .update(healthSamples)
        .set({
          source,
          steps: values.steps ?? existing.steps,
          activeKcal: values.activeKcal ?? existing.activeKcal,
          restingHr: values.restingHr ?? existing.restingHr,
          sleepHours: values.sleepHours != null ? String(values.sleepHours) : existing.sleepHours,
          distanceKm: values.distanceKm != null ? String(values.distanceKm) : existing.distanceKm,
        })
        .where(eq(healthSamples.id, existing.id));
    } else {
      await tx.insert(healthSamples).values({
        gymId,
        memberId,
        date,
        source,
        steps: values.steps,
        activeKcal: values.activeKcal,
        restingHr: values.restingHr,
        sleepHours: values.sleepHours != null ? String(values.sleepHours) : null,
        distanceKm: values.distanceKm != null ? String(values.distanceKm) : null,
      });
    }
  });

  // Best-effort Mongo mirror (Postgres above stays the read source).
  void saveHealthSampleDoc({ gymId, memberId, date, source, values });
}

export async function importHealthSamples(
  gymId: string,
  memberId: string,
  samples: HealthSampleInput[]
): Promise<number> {
  let ok = 0;
  for (const s of samples.slice(0, 366)) {
    try {
      await importHealthSample(gymId, memberId, s);
      ok++;
    } catch {
      // skip bad rows, keep importing the rest
    }
  }
  return ok;
}

export async function listHealthSamples(
  gymId: string,
  memberId: string,
  days = 30
): Promise<HealthSampleRow[]> {
  const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select()
      .from(healthSamples)
      .where(and(eq(healthSamples.memberId, memberId), gte(healthSamples.date, since)))
      .orderBy(asc(healthSamples.date));
    return rows.map((r) => ({
      date: r.date,
      source: r.source,
      steps: r.steps,
      activeKcal: r.activeKcal,
      restingHr: r.restingHr,
      sleepHours: r.sleepHours != null ? Number(r.sleepHours) : null,
      distanceKm: r.distanceKm != null ? Number(r.distanceKm) : null,
    }));
  });
}


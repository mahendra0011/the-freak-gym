import { and, asc, desc, eq, gte, inArray, lte, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import {
  attendance,
  bodyScans,
  cardioSessions,
  challengeParticipants,
  communityPosts,
  foodLogs,
  healthReports,
  healthSamples,
  injuries,
  memberGoals,
  members,
  notifications,
  nutritionTargets,
  thaliCorrections,
  users,
  wearableConnections,
  wellnessLogs,
  workoutSessions,
  workoutSets,
} from "@/lib/db/schema";
import { addDays, todayIST } from "./membership";
import { computeRecovery, type RecoveryResult } from "./recovery";
import { addWeeks } from "./wellnessDates";
import { buildInjuryPlan, type InjuryPlan } from "./injuryPlan";
import { computeBadges, computeStreak, computeXp, levelForXp, monthRange, type BadgeStats, type LevelInfo, type XpStats } from "./gamification";
import { computeMoodInsights, type MoodInsight } from "./moodInsights";

export class WellnessError extends Error {}

/* ------------------------------------------------------------------ */
/* Daily wellness check-in                                            */
/* ------------------------------------------------------------------ */

export type WellnessLogRow = {
  date: string;
  sleepHours: number | null;
  sleepQuality: number | null;
  stress: number | null;
  mood: number | null;
  cravings: number | null;
  soreness: number | null;
  hrvMs: number | null;
  plankSec: number | null;
  notes: string | null;
};

export type WellnessInput = {
  date?: string;
  sleepHours?: number | null;
  sleepQuality?: number | null;
  stress?: number | null;
  mood?: number | null;
  cravings?: number | null;
  soreness?: number | null;
  hrvMs?: number | null;
  plankSec?: number | null;
  notes?: string | null;
};

function optInt(v: unknown, lo: number, hi: number, label: string): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new WellnessError(`${label} must be a number`);
  if (n < lo || n > hi) throw new WellnessError(`${label} must be between ${lo} and ${hi}`);
  return Math.round(n);
}

function optFloat(v: unknown, lo: number, hi: number, label: string): number | null {
  if (v == null || v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n)) throw new WellnessError(`${label} must be a number`);
  if (n < lo || n > hi) throw new WellnessError(`${label} must be between ${lo} and ${hi}`);
  return Math.round(n * 10) / 10;
}

function mapLog(r: typeof wellnessLogs.$inferSelect): WellnessLogRow {
  return {
    date: r.date,
    sleepHours: r.sleepHours != null ? Number(r.sleepHours) : null,
    sleepQuality: r.sleepQuality ?? null,
    stress: r.stress ?? null,
    mood: r.mood ?? null,
    cravings: r.cravings ?? null,
    soreness: r.soreness ?? null,
    hrvMs: r.hrvMs ?? null,
    plankSec: r.plankSec ?? null,
    notes: r.notes ?? null,
  };
}

export async function upsertWellnessLog(gymId: string, memberId: string, input: WellnessInput): Promise<WellnessLogRow> {
  const today = todayIST();
  const date = input.date && /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : today;
  if (date > today) throw new WellnessError("You cannot log a future date");
  if (date < addDays(today, -60)) throw new WellnessError("You can only log the last 60 days");

  const sleepHoursNum = optFloat(input.sleepHours, 0, 16, "Sleep hours");
  const values = {
    sleepHours: sleepHoursNum != null ? sleepHoursNum.toFixed(1) : null,
    sleepQuality: optInt(input.sleepQuality, 1, 5, "Sleep quality"),
    stress: optInt(input.stress, 1, 5, "Stress"),
    mood: optInt(input.mood, 1, 5, "Mood"),
    cravings: optInt(input.cravings, 1, 5, "Cravings"),
    soreness: optInt(input.soreness, 1, 5, "Soreness"),
    hrvMs: optInt(input.hrvMs, 5, 250, "HRV"),
    plankSec: optInt(input.plankSec, 0, 3600, "Plank seconds"),
    notes: typeof input.notes === "string" ? input.notes.trim().slice(0, 500) || null : null,
  };
  if (Object.values(values).every((v) => v == null)) {
    throw new WellnessError("Fill at least one field before saving");
  }

  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .insert(wellnessLogs)
      .values({ memberId, date, ...values })
      .onConflictDoUpdate({
        target: [wellnessLogs.memberId, wellnessLogs.date],
        set: { ...values, updatedAt: new Date() },
      })
      .returning();
    return mapLog(row);
  });
}

export async function getWellnessLog(gymId: string, memberId: string, date = todayIST()): Promise<WellnessLogRow | null> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select()
      .from(wellnessLogs)
      .where(and(eq(wellnessLogs.memberId, memberId), eq(wellnessLogs.date, date)))
      .limit(1);
    return row ? mapLog(row) : null;
  });
}

export async function listWellnessLogs(gymId: string, memberId: string, days = 30): Promise<WellnessLogRow[]> {
  const since = addDays(todayIST(), -Math.max(1, Math.min(180, days)));
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select()
      .from(wellnessLogs)
      .where(and(eq(wellnessLogs.memberId, memberId), gte(wellnessLogs.date, since)))
      .orderBy(asc(wellnessLogs.date));
    return rows.map(mapLog);
  });
}

/** Sleep / HRV / hard sets from the last 48 h + the latest check-in. */
export async function getRecoveryToday(
  gymId: string,
  memberId: string
): Promise<{
  result: RecoveryResult;
  date: string;
  hasCheckin: boolean;
  log: WellnessLogRow | null;
  wearableSleepHours: number | null;
  wearableRestingHr: number | null;
  hardSets48h: number;
}> {
  const today = todayIST();
  return withTenant(gymId, async (tx) => {
    const [log] = await tx
      .select()
      .from(wellnessLogs)
      .where(and(eq(wellnessLogs.memberId, memberId), eq(wellnessLogs.date, today)))
      .limit(1);

    const sinceDay = addDays(today, -1);
    const [sample] = await tx
      .select({ sleepHours: healthSamples.sleepHours, restingHr: healthSamples.restingHr })
      .from(healthSamples)
      .where(and(eq(healthSamples.memberId, memberId), gte(healthSamples.date, sinceDay), lte(healthSamples.date, today)))
      .orderBy(desc(healthSamples.date))
      .limit(1);

    const sinceTs = new Date(Date.now() - 48 * 3600 * 1000);
    const [setsRow] = await tx
      .select({ c: sql<number>`count(*)::int` })
      .from(workoutSets)
      .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSets.sessionId))
      .where(
        and(
          eq(workoutSessions.memberId, memberId),
          gte(workoutSessions.createdAt, sinceTs),
          sql`${workoutSets.setType} <> 'warmup'`
        )
      );

    const mapped = log ? mapLog(log) : null;
    const wearableSleepHours = sample?.sleepHours != null ? Number(sample.sleepHours) : null;
    const wearableRestingHr = sample?.restingHr ?? null;
    const hardSets48h = Number(setsRow?.c ?? 0);
    const result = computeRecovery({
      sleepHours: mapped?.sleepHours ?? wearableSleepHours,
      sleepQuality: mapped?.sleepQuality ?? null,
      hrvMs: mapped?.hrvMs ?? null,
      restingHr: wearableRestingHr,
      soreness: mapped?.soreness ?? null,
      stress: mapped?.stress ?? null,
      mood: mapped?.mood ?? null,
      hardSets48h,
    });
    return {
      result,
      date: today,
      hasCheckin: Boolean(mapped),
      log: mapped,
      wearableSleepHours,
      wearableRestingHr,
      hardSets48h,
    };
  });
}

/* ------------------------------------------------------------------ */
/* Injuries                                                           */
/* ------------------------------------------------------------------ */

export type InjuryRow = {
  id: string;
  area: string;
  description: string | null;
  painLevel: number;
  status: string;
  startedOn: string;
  expectedWeeks: number;
  createdAt: string;
};

export async function addInjury(
  gymId: string,
  memberId: string,
  input: { area: string; description?: string | null; painLevel?: number; expectedWeeks?: number }
): Promise<InjuryRow> {
  const area = input.area.trim().toLowerCase().slice(0, 40);
  if (!/^[a-z_]+$/.test(area)) throw new WellnessError("Choose an injury area");
  const painLevel = Math.max(1, Math.min(10, Math.round(Number(input.painLevel ?? 4) || 4)));
  const expectedWeeks = Math.max(1, Math.min(12, Math.round(Number(input.expectedWeeks ?? 4) || 4)));
  const description = typeof input.description === "string" ? input.description.trim().slice(0, 300) || null : null;
  const today = todayIST();

  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .insert(injuries)
      .values({ memberId, area, description, painLevel, expectedWeeks, startedOn: today, status: "active" })
      .returning();
    return {
      id: row.id,
      area: row.area,
      description: row.description,
      painLevel: row.painLevel,
      status: row.status,
      startedOn: row.startedOn,
      expectedWeeks: row.expectedWeeks,
      createdAt: row.createdAt.toISOString(),
    };
  });
}

export async function listInjuries(gymId: string, memberId: string): Promise<InjuryRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select()
      .from(injuries)
      .where(eq(injuries.memberId, memberId))
      .orderBy(desc(injuries.createdAt))
      .limit(20);
    return rows.map((row) => ({
      id: row.id,
      area: row.area,
      description: row.description,
      painLevel: row.painLevel,
      status: row.status,
      startedOn: row.startedOn,
      expectedWeeks: row.expectedWeeks,
      createdAt: row.createdAt.toISOString(),
    }));
  });
}

export async function resolveInjury(gymId: string, memberId: string, injuryId: string): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(injuryId)) throw new WellnessError("Invalid injury");
  await withTenant(gymId, async (tx) => {
    const updated = await tx
      .update(injuries)
      .set({ status: "recovered", resolvedAt: new Date() })
      .where(and(eq(injuries.id, injuryId), eq(injuries.memberId, memberId)))
      .returning({ id: injuries.id });
    if (!updated.length) throw new WellnessError("Injury not found");
  });
}

/**
 * Latest active/recovering injury per member for a gym, in one query.
 * Used by batch views (owner briefs) so they never do one query per member.
 */
export async function listActiveInjuriesByMember(gymId: string): Promise<Map<string, InjuryRow>> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select()
      .from(injuries)
      .where(inArray(injuries.status, ["active", "recovering"]))
      .orderBy(desc(injuries.createdAt));
    const map = new Map<string, InjuryRow>();
    for (const row of rows) {
      if (map.has(row.memberId)) continue;
      map.set(row.memberId, {
        id: row.id,
        area: row.area,
        description: row.description,
        painLevel: row.painLevel,
        status: row.status,
        startedOn: row.startedOn,
        expectedWeeks: row.expectedWeeks,
        createdAt: row.createdAt.toISOString(),
      });
    }
    return map;
  });
}

export type ActiveInjuryView = { injury: InjuryRow; plan: InjuryPlan; weekNumber: number; totalWeeks: number };

export async function getActiveInjuryPlan(gymId: string, memberId: string): Promise<ActiveInjuryView | null> {
  const rows = await listInjuries(gymId, memberId);
  const active = rows.find((r) => r.status === "active" || r.status === "recovering");
  if (!active) return null;
  const daysSince = Math.max(0, Math.floor((Date.parse(`${todayIST()}T00:00:00Z`) - Date.parse(`${active.startedOn}T00:00:00Z`)) / 86400000));
  const weekNumber = Math.min(active.expectedWeeks, Math.floor(daysSince / 7) + 1);
  return {
    injury: active,
    plan: buildInjuryPlan(active.area, active.painLevel, active.expectedWeeks),
    weekNumber,
    totalWeeks: active.expectedWeeks,
  };
}

/* ------------------------------------------------------------------ */
/* Body scans                                                         */
/* ------------------------------------------------------------------ */

export type BodyScanRow = {
  id: string;
  date: string;
  frontUrl: string | null;
  sideUrl: string | null;
  bfLow: number | null;
  bfHigh: number | null;
  confidence: string | null;
  summary: string | null;
  createdAt: string;
};

export async function saveBodyScan(
  gymId: string,
  memberId: string,
  input: { frontUrl?: string | null; sideUrl?: string | null; bfLow: number; bfHigh: number; confidence?: string | null; summary?: string | null; details?: unknown }
): Promise<BodyScanRow> {
  const bfLow = Math.max(3, Math.min(60, Math.round(Number(input.bfLow) * 10) / 10));
  const bfHigh = Math.max(bfLow, Math.min(65, Math.round(Number(input.bfHigh) * 10) / 10));
  if (!Number.isFinite(bfLow) || !Number.isFinite(bfHigh)) throw new WellnessError("Invalid body-fat range");
  const date = todayIST();
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .insert(bodyScans)
      .values({
        memberId,
        date,
        frontUrl: input.frontUrl ?? null,
        sideUrl: input.sideUrl ?? null,
        bfLow: String(bfLow),
        bfHigh: String(bfHigh),
        confidence: input.confidence ?? null,
        summary: input.summary ?? null,
        details: input.details ?? null,
      })
      .returning();
    return {
      id: row.id,
      date: row.date,
      frontUrl: row.frontUrl,
      sideUrl: row.sideUrl,
      bfLow: row.bfLow != null ? Number(row.bfLow) : null,
      bfHigh: row.bfHigh != null ? Number(row.bfHigh) : null,
      confidence: row.confidence,
      summary: row.summary,
      createdAt: row.createdAt.toISOString(),
    };
  });
}

export async function listBodyScans(gymId: string, memberId: string, limit = 12): Promise<BodyScanRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select()
      .from(bodyScans)
      .where(eq(bodyScans.memberId, memberId))
      .orderBy(desc(bodyScans.createdAt))
      .limit(limit);
    return rows.map((row) => ({
      id: row.id,
      date: row.date,
      frontUrl: row.frontUrl,
      sideUrl: row.sideUrl,
      bfLow: row.bfLow != null ? Number(row.bfLow) : null,
      bfHigh: row.bfHigh != null ? Number(row.bfHigh) : null,
      confidence: row.confidence,
      summary: row.summary,
      createdAt: row.createdAt.toISOString(),
    }));
  });
}

export async function deleteBodyScan(gymId: string, memberId: string, scanId: string): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(scanId)) throw new WellnessError("Invalid scan");
  await withTenant(gymId, async (tx) => {
    const deleted = await tx
      .delete(bodyScans)
      .where(and(eq(bodyScans.id, scanId), eq(bodyScans.memberId, memberId)))
      .returning({ id: bodyScans.id });
    if (!deleted.length) throw new WellnessError("Scan not found");
  });
}

/* ------------------------------------------------------------------ */
/* Health reports                                                     */
/* ------------------------------------------------------------------ */

export type HealthMarker = {
  name: string;
  value: string;
  unit?: string;
  range?: string;
  status: "low" | "normal" | "high" | "unknown";
  meaning?: string;
};

export type HealthReportRow = {
  id: string;
  title: string;
  reportDate: string | null;
  fileUrl: string | null;
  markers: HealthMarker[];
  summary: string | null;
  flagged: boolean;
  flagReason: string | null;
  status: string;
  createdAt: string;
};

function mapReport(row: typeof healthReports.$inferSelect): HealthReportRow {
  const markers = Array.isArray(row.markers) ? (row.markers as HealthMarker[]) : [];
  return {
    id: row.id,
    title: row.title,
    reportDate: row.reportDate,
    fileUrl: row.fileUrl,
    markers,
    summary: row.summary,
    flagged: row.flagged,
    flagReason: row.flagReason,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Owner-side queue: flagged reports that still need a dietitian or doctor review. */
export async function listFlaggedHealthReports(
  gymId: string,
  limit = 20
): Promise<(HealthReportRow & { memberId: string; memberName: string })[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        report: healthReports,
        memberId: healthReports.memberId,
        memberName: users.name,
      })
      .from(healthReports)
      .leftJoin(members, eq(members.id, healthReports.memberId))
      .leftJoin(users, eq(users.id, members.userId))
      .where(eq(healthReports.flagged, true))
      .orderBy(desc(healthReports.createdAt))
      .limit(limit);
    return rows.map((r) => ({
      ...mapReport(r.report),
      memberId: r.memberId,
      memberName: r.memberName ?? "Member",
    }));
  });
}

export async function setHealthReportStatus(gymId: string, reportId: string, status: "new" | "reviewed"): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(reportId)) throw new WellnessError("Invalid report");
  await withTenant(gymId, async (tx) => {
    await tx.update(healthReports).set({ status }).where(eq(healthReports.id, reportId));
  });
}

/** Notify the gym owner's user account (bell notification) when staff attention is needed. */
export async function notifyGymOwner(gymId: string, title: string, body: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const owners = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.gymId, gymId), eq(users.role, "owner")))
      .limit(3);
    if (owners.length === 0) return;
    await tx.insert(notifications).values(
      owners.map((o) => ({ gymId, userId: o.id, title: title.slice(0, 160), body: body.slice(0, 500) }))
    );
  });
}

export async function saveHealthReport(
  gymId: string,
  memberId: string,
  input: {
    title: string;
    reportDate?: string | null;
    fileUrl?: string | null;
    markers?: HealthMarker[];
    summary?: string | null;
    flagged?: boolean;
    flagReason?: string | null;
  }
): Promise<HealthReportRow> {
  const title = (input.title || "Blood report").trim().slice(0, 120) || "Blood report";
  const reportDate = input.reportDate && /^\d{4}-\d{2}-\d{2}$/.test(input.reportDate) ? input.reportDate : null;
  const flagged = Boolean(input.flagged);
  const row = await withTenant(gymId, async (tx) => {
    const [inserted] = await tx
      .insert(healthReports)
      .values({
        memberId,
        title,
        reportDate,
        fileUrl: input.fileUrl ?? null,
        markers: Array.isArray(input.markers) ? input.markers.slice(0, 40) : [],
        summary: input.summary ? String(input.summary).slice(0, 4000) : null,
        flagged,
        flagReason: input.flagReason ? String(input.flagReason).slice(0, 500) : null,
      })
      .returning();
    return inserted;
  });

  if (flagged) {
    // Best-effort owner alert - a failed notification must never lose the report.
    try {
      const [member] = await withTenant(gymId, (tx) =>
        tx
          .select({ name: users.name })
          .from(members)
          .leftJoin(users, eq(users.id, members.userId))
          .where(eq(members.id, memberId))
          .limit(1)
      );
      await notifyGymOwner(
        gymId,
        `Health report flagged: ${member?.name ?? "Member"}`,
        `${title} has values that need a dietitian or doctor review. ${input.flagReason ?? ""}`.trim()
      );
    } catch {
      // ignore notification failures
    }
  }
  return mapReport(row);
}

export async function listHealthReports(gymId: string, memberId: string, limit = 10): Promise<HealthReportRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select()
      .from(healthReports)
      .where(eq(healthReports.memberId, memberId))
      .orderBy(desc(healthReports.createdAt))
      .limit(limit);
    return rows.map(mapReport);
  });
}

export async function deleteHealthReport(gymId: string, memberId: string, reportId: string): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(reportId)) throw new WellnessError("Invalid report");
  await withTenant(gymId, async (tx) => {
    const deleted = await tx
      .delete(healthReports)
      .where(and(eq(healthReports.id, reportId), eq(healthReports.memberId, memberId)))
      .returning({ id: healthReports.id });
    if (!deleted.length) throw new WellnessError("Report not found");
  });
}

/* ------------------------------------------------------------------ */
/* Thali scanner learning loop                                        */
/* ------------------------------------------------------------------ */

export type ThaliItem = { name: string; qty: number; kcal: number; protein: number };

export async function recentThaliCorrections(
  gymId: string,
  memberId: string,
  limit = 5
): Promise<{ description: string | null; predicted: ThaliItem[]; corrected: ThaliItem[] }[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select()
      .from(thaliCorrections)
      .where(eq(thaliCorrections.memberId, memberId))
      .orderBy(desc(thaliCorrections.createdAt))
      .limit(limit);
    return rows.map((r) => ({
      description: r.description,
      predicted: Array.isArray(r.predicted) ? (r.predicted as ThaliItem[]) : [],
      corrected: Array.isArray(r.corrected) ? (r.corrected as ThaliItem[]) : [],
    }));
  });
}

export async function saveThaliCorrection(
  gymId: string,
  memberId: string,
  input: { description?: string | null; predicted: ThaliItem[]; corrected: ThaliItem[] }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await tx.insert(thaliCorrections).values({
      memberId,
      description: input.description ? input.description.slice(0, 400) : null,
      predicted: input.predicted.slice(0, 12),
      corrected: input.corrected.slice(0, 12),
    });
  });
}

/* ------------------------------------------------------------------ */
/* Wearable connections                                               */
/* ------------------------------------------------------------------ */

export type WearableConnectionRow = {
  provider: string;
  status: string;
  deviceName: string | null;
  lastSyncAt: string | null;
};

export async function listWearableConnections(gymId: string, memberId: string): Promise<WearableConnectionRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select()
      .from(wearableConnections)
      .where(eq(wearableConnections.memberId, memberId));
    return rows.map((r) => ({
      provider: r.provider,
      status: r.status,
      deviceName: r.deviceName,
      lastSyncAt: r.lastSyncAt ? r.lastSyncAt.toISOString() : null,
    }));
  });
}

export async function connectWearable(
  gymId: string,
  memberId: string,
  provider: string,
  deviceName?: string | null
): Promise<void> {
  if (!/^[a-z0-9_]{2,32}$/.test(provider)) throw new WellnessError("Invalid provider");
  const name = typeof deviceName === "string" ? deviceName.trim().slice(0, 60) || null : null;
  await withTenant(gymId, async (tx) => {
    await tx
      .insert(wearableConnections)
      .values({ memberId, provider, status: "connected", deviceName: name, lastSyncAt: new Date() })
      .onConflictDoUpdate({
        target: [wearableConnections.memberId, wearableConnections.provider],
        set: { status: "connected", deviceName: name, lastSyncAt: new Date() },
      });
  });
}

export async function touchWearableSync(gymId: string, memberId: string, provider: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await tx
      .update(wearableConnections)
      .set({ lastSyncAt: new Date() })
      .where(and(eq(wearableConnections.memberId, memberId), eq(wearableConnections.provider, provider)));
  });
}

export async function disconnectWearable(gymId: string, memberId: string, provider: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await tx
      .delete(wearableConnections)
      .where(and(eq(wearableConnections.memberId, memberId), eq(wearableConnections.provider, provider)));
  });
}

/* ------------------------------------------------------------------ */
/* Fasting mode                                                       */
/* ------------------------------------------------------------------ */

export async function setFastingMode(gymId: string, memberId: string, mode: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const updated = await tx
      .update(memberGoals)
      .set({ fastingMode: mode === "none" ? null : mode, updatedAt: new Date() })
      .where(eq(memberGoals.memberId, memberId))
      .returning({ id: memberGoals.id });
    if (updated.length === 0) {
      throw new WellnessError("Complete onboarding first - then your fasting plan can be saved.");
    }
  });
}

export async function getFastingMode(gymId: string, memberId: string): Promise<string | null> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({ fastingMode: memberGoals.fastingMode })
      .from(memberGoals)
      .where(eq(memberGoals.memberId, memberId))
      .limit(1);
    return row?.fastingMode ?? null;
  });
}

/* ------------------------------------------------------------------ */
/* Gamification + mood insights                                       */
/* ------------------------------------------------------------------ */

export type MemberGamification = {
  xp: number;
  xpBreakdown: { label: string; xp: number }[];
  streakDays: number;
  level: LevelInfo;
  badges: { id: string; label: string; hint: string; earned: boolean }[];
  earnedBadges: number;
  stats: XpStats & { maxSteps: number; plankTotalSec: number; visitsThisMonth: number };
};

export async function getMemberGamification(gymId: string, memberId: string): Promise<MemberGamification> {
  const today = todayIST();
  const month = monthRange(today);
  return withTenant(gymId, async (tx) => {
    const [attRows, setRows, foodRows, cardioRows, wellRows, prRow, joinRow, postRow, stepsRow, monthVisitsRow, plankRow] =
      await Promise.all([
        tx
          .select({ d: sql<string>`to_char(${attendance.checkIn} at time zone 'Asia/Kolkata', 'YYYY-MM-DD')` })
          .from(attendance)
          .where(eq(attendance.memberId, memberId)),
        tx
          .select({ d: workoutSessions.date, working: sql<number>`count(*) filter (where ${workoutSets.setType} <> 'warmup')::int` })
          .from(workoutSessions)
          .innerJoin(workoutSets, eq(workoutSets.sessionId, workoutSessions.id))
          .where(eq(workoutSessions.memberId, memberId))
          .groupBy(workoutSessions.date),
        tx
          .select({ d: sql<string>`to_char(${foodLogs.loggedAt} at time zone 'Asia/Kolkata', 'YYYY-MM-DD')` })
          .from(foodLogs)
          .where(eq(foodLogs.memberId, memberId)),
        tx.select({ d: cardioSessions.date }).from(cardioSessions).where(eq(cardioSessions.memberId, memberId)),
        tx.select({ d: wellnessLogs.date, plankSec: wellnessLogs.plankSec }).from(wellnessLogs).where(eq(wellnessLogs.memberId, memberId)),
        tx
          .select({ c: sql<number>`count(*)::int` })
          .from(workoutSets)
          .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSets.sessionId))
          .where(and(eq(workoutSessions.memberId, memberId), eq(workoutSets.isPr, true))),
        tx.select({ c: sql<number>`count(*)::int` }).from(challengeParticipants).where(eq(challengeParticipants.memberId, memberId)),
        tx.select({ c: sql<number>`count(*)::int` }).from(communityPosts).where(eq(communityPosts.memberId, memberId)),
        tx
          .select({ m: sql<number>`coalesce(max(${healthSamples.steps}), 0)::int` })
          .from(healthSamples)
          .where(eq(healthSamples.memberId, memberId)),
        tx
          .select({ c: sql<number>`count(*)::int` })
          .from(attendance)
          .where(
            and(
              eq(attendance.memberId, memberId),
              gte(attendance.checkIn, new Date(`${month.start}T00:00:00+05:30`))
            )
          ),
        tx
          .select({ s: sql<number>`coalesce(sum(${wellnessLogs.plankSec}), 0)::int` })
          .from(wellnessLogs)
          .where(
            and(
              eq(wellnessLogs.memberId, memberId),
              gte(wellnessLogs.date, month.start)
            )
          ),
      ]);

    const attendanceDates = attRows.map((r) => r.d);
    const workoutDays = setRows.filter((r) => Number(r.working) > 0).length;
    const workingSets = setRows.reduce((a, r) => a + Number(r.working), 0);
    const foodLogDays = new Set(foodRows.map((r) => r.d)).size;
    const cardioDates = Array.from(new Set(cardioRows.map((r) => r.d)));
    const wellnessDates = wellRows.map((r) => r.d);
    const prCount = Number(prRow[0]?.c ?? 0);
    const challengeJoins = Number(joinRow[0]?.c ?? 0);
    const posts = Number(postRow[0]?.c ?? 0);
    const maxSteps = Number(stepsRow[0]?.m ?? 0);
    const visitsThisMonth = Number(monthVisitsRow[0]?.c ?? 0);
    const plankTotalSec = Number(plankRow[0]?.s ?? 0);

    const xpStats: XpStats = {
      attendanceDays: attendanceDates.length,
      workoutDays,
      foodLogDays,
      cardioDays: cardioDates.length,
      wellnessDays: wellnessDates.length,
      prCount,
      challengeJoins,
      posts,
      workingSets,
    };
    const { total: xp, breakdown } = computeXp(xpStats);
    const activityDates = Array.from(
      new Set([...attendanceDates, ...setRows.map((r) => r.d), ...foodRows.map((r) => r.d), ...cardioDates, ...wellnessDates])
    );
    const activeDates = activityDates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
    const streakDays = computeStreak(activeDates, today, (iso, delta) => addDays(iso, delta));
    const level = levelForXp(xp);
    const badgeStats: BadgeStats = {
      xp,
      streakDays,
      visitsThisMonth,
      attendanceDays: attendanceDates.length,
      workingSets,
      prCount,
      challengeJoins,
      wellnessDays: wellnessDates.length,
      maxSteps,
      plankTotalSec,
      cardioDays: cardioDates.length,
    };
    const badges = computeBadges(badgeStats);
    return {
      xp,
      xpBreakdown: breakdown,
      streakDays,
      level,
      badges,
      earnedBadges: badges.filter((b) => b.earned).length,
      stats: { ...xpStats, maxSteps, plankTotalSec, visitsThisMonth },
    };
  });
}

/** Mood / sleep / craving correlations for the wellness page. */
export async function getMoodInsights(gymId: string, memberId: string): Promise<{ insights: MoodInsight[]; avgMood: number | null; avgSleep: number | null; avgStress: number | null }> {
  const logs = await listWellnessLogs(gymId, memberId, 30);
  return computeMoodInsights(logs);
}

/* ------------------------------------------------------------------ */
/* Adaptive TDEE persistence + 14-day auto engine                     */
/* ------------------------------------------------------------------ */

export async function markAdaptiveTdee(gymId: string, memberId: string, kcal: number): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await tx
      .update(memberGoals)
      .set({ tdeeAdaptiveKcal: Math.round(kcal), tdeeCalcAt: new Date(), updatedAt: new Date() })
      .where(eq(memberGoals.memberId, memberId));
  });
}

export async function getTdeeEngineState(
  gymId: string,
  memberId: string
): Promise<{ adaptiveKcal: number | null; calcAt: Date | null; nextReviewOn: string | null }> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({ k: memberGoals.tdeeAdaptiveKcal, at: memberGoals.tdeeCalcAt })
      .from(memberGoals)
      .where(eq(memberGoals.memberId, memberId))
      .limit(1);
    const at = row?.at ?? null;
    return {
      adaptiveKcal: row?.k ?? null,
      calcAt: at,
      nextReviewOn: at ? addDays(todayISTFrom(at), 14) : null,
    };
  });
}

function todayISTFrom(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export { addWeeks, monthRange };

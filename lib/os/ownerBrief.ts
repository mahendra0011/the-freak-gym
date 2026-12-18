import { and, desc, eq, gte, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import { attendance, bodyMetrics, memberGoals, members, users, workoutSessions } from "@/lib/db/schema";
import { listChurnRisk } from "./insights";
import { todayIST } from "./membership";
import { listActiveInjuriesByMember } from "./wellness";

export type MemberBrief = {
  memberId: string;
  name: string;
  signals: string[];
  suggestion: string;
  /** 0-100 priority used for sorting. */
  priority: number;
};

function istDate(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

function addDaysISO(iso: string, delta: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/**
 * Owner Copilot daily brief: server-side deterministic signals per member
 * (skipped days, attendance drop, weight plateau, missing workouts, injury)
 * with a rule-based suggestion the AI step can polish.
 */
export async function computeMemberBriefs(gymId: string, limit = 10): Promise<MemberBrief[]> {
  const today = todayIST();
  const d7 = addDaysISO(today, -7);
  const d14 = addDaysISO(today, -14);

  const [churn, memberRows, attRows, lastAttRows, workoutRows, activeInjuries] = await Promise.all([
    listChurnRisk(gymId).catch(() => []),
    withTenant(gymId, (tx) =>
      tx
        .select({
          memberId: members.id,
          name: users.name,
          goal: memberGoals.goal,
          targetWeight: memberGoals.targetWeight,
        })
        .from(members)
        .leftJoin(users, eq(users.id, members.userId))
        .leftJoin(memberGoals, eq(memberGoals.memberId, members.id))
        .limit(500)
    ),
    withTenant(gymId, (tx) =>
      tx
        .select({
          memberId: attendance.memberId,
          last7: sql<number>`count(*) filter (where (${attendance.checkIn} at time zone 'Asia/Kolkata')::date > (${today}::date - 7))::int`,
          prev7: sql<number>`count(*) filter (where (${attendance.checkIn} at time zone 'Asia/Kolkata')::date <= (${today}::date - 7) and (${attendance.checkIn} at time zone 'Asia/Kolkata')::date > (${today}::date - 14))::int`,
        })
        .from(attendance)
        .where(gte(attendance.checkIn, new Date(`${d14}T00:00:00+05:30`)))
        .groupBy(attendance.memberId)
    ),
    withTenant(gymId, (tx) =>
      tx
        .select({
          memberId: attendance.memberId,
          last: sql<string | null>`to_char(max(${attendance.checkIn}) at time zone 'Asia/Kolkata', 'YYYY-MM-DD')`,
        })
        .from(attendance)
        .groupBy(attendance.memberId)
    ),
    withTenant(gymId, (tx) =>
      tx
        .select({ memberId: workoutSessions.memberId, c: sql<number>`count(*)::int` })
        .from(workoutSessions)
        .where(gte(workoutSessions.date, addDaysISO(today, -14)))
        .groupBy(workoutSessions.memberId)
    ),
    listActiveInjuriesByMember(gymId).catch(() => new Map<string, never>()),
  ]);

  const churnById = new Map(churn.map((c) => [c.memberId, c]));
  const attById = new Map(attRows.map((a) => [a.memberId, a]));
  const lastById = new Map(lastAttRows.map((a) => [a.memberId, a.last]));
  const workoutById = new Map(workoutRows.map((w) => [w.memberId, Number(w.c)]));

  // Weights for plateau detection (last 30 days, per member).
  const weightRows = await withTenant(gymId, (tx) =>
    tx
      .select({
        memberId: bodyMetrics.memberId,
        date: bodyMetrics.date,
        weightKg: bodyMetrics.weightKg,
      })
      .from(bodyMetrics)
      .where(and(gte(bodyMetrics.date, addDaysISO(today, -30)), sql`${bodyMetrics.weightKg} is not null`))
      .orderBy(bodyMetrics.memberId, bodyMetrics.date)
  );
  const weightsByMember = new Map<string, { date: string; kg: number }[]>();
  for (const r of weightRows) {
    if (r.weightKg == null) continue;
    const list = weightsByMember.get(r.memberId) ?? [];
    list.push({ date: r.date, kg: Number(r.weightKg) });
    weightsByMember.set(r.memberId, list);
  }

  const briefs: MemberBrief[] = [];
  for (const m of memberRows) {
    const name = m.name ?? "Member";
    const signals: string[] = [];
    let priority = 0;
    let suggestion = "";
    const dry = m.goal === "fat_loss" || m.goal === "fat_loss_aggressive";

    const c = churnById.get(m.memberId);
    if (c && c.risk >= 60) {
      signals.push(`High churn risk (${c.risk}/100): ${c.reasons.slice(0, 2).join(", ") || "low activity"}`);
      priority += 45;
      suggestion = "Call today, check for any plan or dues issue and invite them for a free PT session this week.";
    } else if (c && c.daysSinceVisit != null && c.daysSinceVisit >= 3) {
      signals.push(`No gym visit for ${c.daysSinceVisit} days`);
      priority += 20;
      suggestion = "Send a friendly check-in message and offer to book their next session.";
    } else if (c && c.daysSinceVisit == null) {
      signals.push("No gym visits logged yet");
      priority += 15;
      suggestion = "Send a welcome message and help them book their first session.";
    }

    const a = attById.get(m.memberId);
    if (a && Number(a.prev7) >= 2 && Number(a.last7) <= Math.floor(Number(a.prev7) / 2)) {
      signals.push(`Attendance fell from ${Number(a.prev7)} visits last week to ${Number(a.last7)} this week`);
      priority += 25;
      if (!suggestion) suggestion = "Call them this week and book fixed workout slots before attendance slips further.";
    }

    const weights = weightsByMember.get(m.memberId) ?? [];
    if (weights.length >= 2) {
      const first = weights[0];
      const last = weights[weights.length - 1];
      const days = Math.round((Date.parse(`${last.date}T00:00:00Z`) - Date.parse(`${first.date}T00:00:00Z`)) / 86400000);
      const delta = Math.abs(last.kg - first.kg);
      if (days >= 10 && delta < 0.3) {
        signals.push(`Weight plateau: ${delta.toFixed(1)} kg change over ${days} days (now ${last.kg} kg)`);
        priority += 20;
        if (!suggestion) {
          suggestion = dry
            ? "Cut about 100 kcal (mostly carbs), add one 20-minute walk or cardio day, and recheck weight in 2 weeks."
            : "Add about 150 kcal and one protein-rich meal, keep training load, and recheck weight in 2 weeks.";
        }
      }
    }

    const lastAtt = lastById.get(m.memberId) ?? null;
    if (lastAtt) {
      const daysSinceWorkout = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${lastAtt}T00:00:00Z`)) / 86400000);
      if (daysSinceWorkout >= 3 && (workoutById.get(m.memberId) ?? 0) === 0 && !suggestion) {
        signals.push("No workout logged in the last 2 weeks");
        priority += 8;
        suggestion = "Share a simple 3-day starter plan and book a quick form-check.";
      }
    }

    const activeInjury = activeInjuries.get(m.memberId);
    if (activeInjury) {
      const injuryDays = Math.max(0, Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${activeInjury.startedOn}T00:00:00Z`)) / 86400000));
      const injuryWeek = Math.min(activeInjury.expectedWeeks, Math.floor(injuryDays / 7) + 1);
      signals.push(`Active ${activeInjury.area} injury (pain ${activeInjury.painLevel}/10, week ${injuryWeek} of ${activeInjury.expectedWeeks})`);
      priority += 12;
      if (!suggestion) suggestion = "Check in on recovery and share the modified plan so they train around the injury.";
    }

    if (signals.length === 0) continue;
    if (!suggestion) suggestion = "Send a quick check-in and confirm their next session.";
    briefs.push({ memberId: m.memberId, name, signals, suggestion, priority });
  }

  return briefs.sort((x, y) => y.priority - x.priority || x.name.localeCompare(y.name)).slice(0, limit);
}

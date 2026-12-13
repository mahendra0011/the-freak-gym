import { and, desc, eq, gte, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import {
  attendance,
  invoices,
  members,
  membershipPlans,
  ptPacks,
  subscriptions,
} from "@/lib/db/schema";
import { addDays, daysBetween, todayIST } from "./membership";

export type MemberHome = {
  memberId: string;
  gymId: string | null;
  memberCode: string;
  status: string;
  planName: string | null;
  planEnd: string | null;
  daysLeft: number | null;
  progressPct: number;
  visitsThisMonth: number;
  streakDays: number;
  xp: number;
  level: string;
  lastVisits: string[];
  duesPending: number;
  duesCount: number;
  ptBalance: number;
};

export async function getMemberHome(userId: string): Promise<MemberHome | null> {
  const db = getDb();
  if (!db) return null;
  // Demo/dev users have non-UUID ids — no member record.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
    return null;
  }

  const [member] = await db
    .select()
    .from(members)
    .where(eq(members.userId, userId))
    .limit(1);
  if (!member) return null;

  const today = todayIST();

  const [sub] = await db
    .select({
      start: subscriptions.start,
      end: subscriptions.end,
      planName: membershipPlans.name,
    })
    .from(subscriptions)
    .leftJoin(membershipPlans, eq(membershipPlans.id, subscriptions.planId))
    .where(
      and(
        eq(subscriptions.memberId, member.id),
        eq(subscriptions.status, "active")
      )
    )
    .orderBy(desc(subscriptions.end))
    .limit(1);

  const monthStart = new Date(`${today.slice(0, 7)}-01T00:00:00+05:30`);
  const [visitsRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(attendance)
    .where(
      and(
        eq(attendance.memberId, member.id),
        gte(attendance.checkIn, monthStart)
      )
    );

  const recent = await db
    .select({ checkIn: attendance.checkIn })
    .from(attendance)
    .where(eq(attendance.memberId, member.id))
    .orderBy(desc(attendance.checkIn))
    .limit(90);

  const allDates = Array.from(
    new Set(
      recent.map(
        (r) =>
          new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Kolkata",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          }).format(r.checkIn)
      )
    )
  );
  let streakDays = 0;
  {
    const set = new Set(allDates);
    let cursor = today;
    if (!set.has(cursor)) cursor = addDays(cursor, -1);
    while (set.has(cursor)) {
      streakDays++;
      cursor = addDays(cursor, -1);
    }
  }

  const [duesRow] = await db
    .select({
      v: sql<string>`coalesce(sum(i.total - coalesce((select sum(p.amount) from payments p where p.invoice_id = i.id and p.status = 'paid'), 0)), 0)::text`,
      c: sql<number>`count(*)::int`,
    })
    .from(invoices)
    .where(
      and(
        eq(invoices.memberId, member.id),
        sql`${invoices.status} in ('issued','partially_paid')`
      )
    );

  const [ptRow] = await db
    .select({
      bal: sql<number>`coalesce(sum(${ptPacks.sessionsTotal} - ${ptPacks.sessionsUsed}), 0)::int`,
    })
    .from(ptPacks)
    .where(eq(ptPacks.memberId, member.id));

  const { foodLogs, workoutSets, workoutSessions } = await import("@/lib/db/schema");
  const [foodCountRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(foodLogs)
    .where(eq(foodLogs.memberId, member.id));
  const [setCountRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(workoutSets)
    .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSets.sessionId))
    .where(eq(workoutSessions.memberId, member.id));
  const [attCountRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(attendance)
    .where(eq(attendance.memberId, member.id));

  const xp =
    (attCountRow?.c ?? 0) * 10 + (foodCountRow?.c ?? 0) * 5 + (setCountRow?.c ?? 0) * 10;
  const level =
    xp >= 6000 ? "Legend" : xp >= 3000 ? "Freak" : xp >= 1500 ? "Beast" : xp >= 500 ? "Regular" : "Rookie";

  let progressPct = 0;
  let daysLeft: number | null = null;
  if (sub) {
    const total = Math.max(1, daysBetween(sub.start, sub.end) + 1);
    const used = Math.min(total, Math.max(0, daysBetween(sub.start, today)));
    progressPct = Math.round((used / total) * 100);
    daysLeft = daysBetween(today, sub.end);
  }

  return {
    memberId: member.id,
    gymId: member.gymId,
    memberCode: member.memberCode,
    status: member.status,
    planName: sub?.planName ?? null,
    planEnd: sub ? sub.end : null,
    daysLeft,
    progressPct,
    visitsThisMonth: visitsRow?.c ?? 0,
    streakDays,
    xp,
    level,
    lastVisits: recent.slice(0, 7).map((r) => r.checkIn.toISOString()),
    duesPending: Number(duesRow?.v ?? 0),
    duesCount: duesRow?.c ?? 0,
    ptBalance: ptRow?.bal ?? 0,
  };
}

export function nextRenewalPreview(endISO: string): string {
  return addDays(endISO, 1);
}

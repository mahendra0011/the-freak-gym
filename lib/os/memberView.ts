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
  const monthStart = new Date(`${today.slice(0, 7)}-01T00:00:00+05:30`);
  const { foodLogs, workoutSets, workoutSessions } = await import("@/lib/db/schema");

  // Independent reads run in parallel — previously 10 sequential round-trips
  // (~3s on a remote DB) blocked the member dashboard.
  const [
    [sub],
    [visitsRow],
    recent,
    openInvoices,
    [ptRow],
    [foodCountRow],
    [setCountRow],
    [attCountRow],
  ] = await Promise.all([
    db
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
      .limit(1),
    db
      .select({ c: sql<number>`count(*)::int` })
      .from(attendance)
      .where(
        and(
          eq(attendance.memberId, member.id),
          gte(attendance.checkIn, monthStart)
        )
      ),
    db
      .select({ checkIn: attendance.checkIn })
      .from(attendance)
      .where(eq(attendance.memberId, member.id))
      .orderBy(desc(attendance.checkIn))
      .limit(90),
    // Dues: fetch open invoices + their payments separately (the fancy
    // coalesce/subquery version failed through drizzle on some drivers).
    db
      .select({ id: invoices.id, total: invoices.total })
      .from(invoices)
      .where(
        and(
          eq(invoices.memberId, member.id),
          sql`${invoices.status} in ('issued','partially_paid')`
        )
      ),
    db
      .select({
        bal: sql<number>`coalesce(sum(${ptPacks.sessionsTotal} - ${ptPacks.sessionsUsed}), 0)::int`,
      })
      .from(ptPacks)
      .where(eq(ptPacks.memberId, member.id)),
    db
      .select({ c: sql<number>`count(*)::int` })
      .from(foodLogs)
      .where(eq(foodLogs.memberId, member.id)),
    db
      .select({ c: sql<number>`count(*)::int` })
      .from(workoutSets)
      .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSets.sessionId))
      .where(eq(workoutSessions.memberId, member.id)),
    db
      .select({ c: sql<number>`count(*)::int` })
      .from(attendance)
      .where(eq(attendance.memberId, member.id)),
  ]);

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

  let duesPending = 0;
  if (openInvoices.length > 0) {
    const { payments } = await import("@/lib/db/schema");
    const { inArray } = await import("drizzle-orm");
    const paidRows = await db
      .select({ invoiceId: payments.invoiceId, amount: payments.amount })
      .from(payments)
      .where(
        and(
          inArray(payments.invoiceId, openInvoices.map((i) => i.id)),
          inArray(payments.status, ["paid", "refunded"])
        )
      );
    const paidByInvoice = new Map<string, number>();
    for (const p of paidRows) {
      if (!p.invoiceId) continue;
      paidByInvoice.set(p.invoiceId, (paidByInvoice.get(p.invoiceId) ?? 0) + Number(p.amount));
    }
    duesPending = openInvoices.reduce(
      (sum, i) => sum + Math.max(0, Number(i.total) - (paidByInvoice.get(i.id) ?? 0)),
      0
    );
  }
  const duesCount = openInvoices.length;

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
    duesPending,
    duesCount,
    ptBalance: ptRow?.bal ?? 0,
  };
}

export function nextRenewalPreview(endISO: string): string {
  return addDays(endISO, 1);
}

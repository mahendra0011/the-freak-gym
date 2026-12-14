import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import {
  attendance,
  dues,
  expenses,
  leads,
  members,
  membershipPlans,
  payments,
  ptPacks,
  subscriptions,
  users,
} from "@/lib/db/schema";
import { addDays, todayIST } from "./membership";

export type ReportsData = {
  collectionToday: number;
  collectionMonth: number;
  expensesMonth: number;
  profitMonth: number;
  activeMembers: number;
  newJoinsMonth: number;
  duesPending: number;
  leadTotal: number;
  leadJoined: number;
  leadConversion: number;
  byMode: { label: string; amount: number }[];
  trend: { label: string; amount: number }[];
  planDue: { name: string; till: string; plan: string | null }[];
  ptDue: { name: string; expiry: string | null; balance: number }[];
  sourceBreakdown: { source: string; joins: number }[];
  heatmap: { day: string; hour: number; count: number }[];
  retention: number | null;
};

function monthKey(offset: number): string {
  const d = new Date(`${todayIST()}T00:00:00`);
  d.setMonth(d.getMonth() - offset);
  return d.toISOString().slice(0, 7);
}

export async function getReports(gymId: string): Promise<ReportsData> {
  return withTenant(gymId, async (tx) => {
    const today = todayIST();
    const monthStart = `${today.slice(0, 7)}-01`;
    const dayStart = new Date(`${today}T00:00:00+05:30`);

    const monthStartDate = new Date(`${monthStart}T00:00:00+05:30`);

    const [todayRow] = await tx
      .select({ v: sql<string>`coalesce(sum(${payments.amount}), 0)::text` })
      .from(payments)
      .where(and(gte(payments.paidAt, dayStart), eq(payments.status, "paid")));

    const [monthRow] = await tx
      .select({ v: sql<string>`coalesce(sum(${payments.amount}), 0)::text` })
      .from(payments)
      .where(and(gte(payments.paidAt, monthStartDate), eq(payments.status, "paid")));

    const [expRow] = await tx
      .select({ v: sql<string>`coalesce(sum(${expenses.amount}), 0)::text` })
      .from(expenses)
      .where(gte(expenses.date, monthStart));

    const [activeRow] = await tx
      .select({ c: sql<number>`count(*)::int` })
      .from(members)
      .where(eq(members.status, "active"));

    const [joinsRow] = await tx
      .select({ c: sql<number>`count(*)::int` })
      .from(members)
      .where(gte(members.joinedOn, monthStart));

    const [duesRow] = await tx
      .select({ v: sql<string>`coalesce(sum(${dues.amount}), 0)::text` })
      .from(dues)
      .where(eq(dues.status, "pending"));

    const leadRows = await tx
      .select({ stage: leads.stage, c: sql<number>`count(*)::int` })
      .from(leads)
      .groupBy(leads.stage);

    let leadTotal = 0;
    let leadJoined = 0;
    for (const r of leadRows) {
      leadTotal += r.c;
      if (r.stage === "joined") leadJoined = r.c;
    }

    const modeRows = await tx
      .select({
        mode: payments.mode,
        v: sql<string>`coalesce(sum(${payments.amount}), 0)::text`,
      })
      .from(payments)
      .where(and(gte(payments.paidAt, monthStartDate), eq(payments.status, "paid")))
      .groupBy(payments.mode)
      .orderBy(desc(sql`sum(${payments.amount})`));

    // 6-month collection trend
    const trend: { label: string; amount: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const key = monthKey(i);
      const start = new Date(`${key}-01T00:00:00+05:30`);
      const [row] = await tx
        .select({ v: sql<string>`coalesce(sum(${payments.amount}), 0)::text` })
        .from(payments)
        .where(
          and(
            gte(payments.paidAt, start),
            lte(payments.paidAt, new Date(start.getTime() + 32 * 86400000)),
            eq(payments.status, "paid")
          )
        );
      trend.push({ label: key, amount: Number(row?.v ?? 0) });
    }

    const dueEnd = addDays(today, 14);
    const planDueRows = await tx
      .select({
        name: users.name,
        till: sql<string>`to_char(${subscriptions.end}, 'YYYY-MM-DD')`,
        plan: membershipPlans.name,
      })
      .from(subscriptions)
      .innerJoin(members, eq(members.id, subscriptions.memberId))
      .innerJoin(users, eq(users.id, members.userId))
      .leftJoin(membershipPlans, eq(membershipPlans.id, subscriptions.planId))
      .where(
        and(
          eq(subscriptions.status, "active"),
          gte(subscriptions.end, today),
          lte(subscriptions.end, dueEnd)
        )
      )
      .orderBy(asc(subscriptions.end))
      .limit(10);

    const ptDueRows = await tx
      .select({
        name: users.name,
        expiry: ptPacks.expiry,
        total: ptPacks.sessionsTotal,
        used: ptPacks.sessionsUsed,
      })
      .from(ptPacks)
      .innerJoin(members, eq(members.id, ptPacks.memberId))
      .innerJoin(users, eq(users.id, members.userId))
      .orderBy(asc(ptPacks.expiry))
      .limit(10);

    const sourceRows = await tx
      .select({
        source: sql<string>`coalesce(nullif(${members.source}, ''), 'walk-in')`,
        c: sql<number>`count(*)::int`,
      })
      .from(members)
      .groupBy(sql`coalesce(nullif(${members.source}, ''), 'walk-in')`)
      .orderBy(desc(sql`count(*)`));

    // Heatmap by weekday/hour (last 28 days). Group by position (1,2) —
    // expression GROUP BY with casts fails on Postgres via drizzle.
    const heatRows = await tx.execute(sql`
      select
        extract(dow from ${attendance.checkIn} at time zone 'Asia/Kolkata')::int as dow,
        extract(hour from ${attendance.checkIn} at time zone 'Asia/Kolkata')::int as hour,
        count(*)::int as c
      from ${attendance}
      where ${attendance.checkIn} >= ${new Date(Date.now() - 28 * 86400000)}
      group by 1, 2
      order by 1, 2
    `);
    const DOW_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const heatmap = (heatRows as unknown as { dow: number; hour: number; c: number }[]).map((r) => ({
      day: DOW_NAMES[r.dow] ?? "Mon",
      hour: r.hour,
      count: r.c,
    }));

    // Retention: renewed subs that started this month vs expired this month
    const [renewedRow] = await tx
      .select({ c: sql<number>`count(*)::int` })
      .from(subscriptions)
      .where(
        and(gte(subscriptions.start, monthStart), sql`${subscriptions.parentSubId} is not null`)
      );
    const [expiredRow] = await tx
      .select({ c: sql<number>`count(*)::int` })
      .from(subscriptions)
      .where(
        and(gte(subscriptions.end, monthStart), lte(subscriptions.end, today), eq(subscriptions.status, "expired"))
      );
    const retention =
      (expiredRow?.c ?? 0) > 0
        ? Math.round(((renewedRow?.c ?? 0) / (expiredRow?.c ?? 1)) * 100)
        : null;

    const collectionMonth = Number(monthRow?.v ?? 0);
    const expensesMonth = Number(expRow?.v ?? 0);

    return {
      collectionToday: Number(todayRow?.v ?? 0),
      collectionMonth,
      expensesMonth,
      profitMonth: collectionMonth - expensesMonth,
      activeMembers: activeRow?.c ?? 0,
      newJoinsMonth: joinsRow?.c ?? 0,
      duesPending: Number(duesRow?.v ?? 0),
      leadTotal,
      leadJoined,
      leadConversion: leadTotal > 0 ? Math.round((leadJoined / leadTotal) * 100) : 0,
      byMode: modeRows.map((r) => ({ label: r.mode, amount: Number(r.v) })),
      trend,
      planDue: planDueRows.map((r) => ({ name: r.name, till: r.till, plan: r.plan })),
      ptDue: ptDueRows.map((r) => ({
        name: r.name,
        expiry: r.expiry,
        balance: Math.max(0, r.total - r.used),
      })),
      sourceBreakdown: sourceRows.map((r) => ({ source: r.source, joins: r.c })),
      heatmap,
      retention,
    };
  });
}

import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import {
  attendance,
  branches,
  dues,
  expenses,
  invoices,
  leads,
  members,
  membershipPlans,
  payments,
  ptPacks,
  subscriptions,
  users,
} from "@/lib/db/schema";
import { addDays, daysBetween, todayIST } from "./membership";

export type ReportPeriod =
  | "today"
  | "yesterday"
  | "7d"
  | "month"
  | "last_month"
  | "3m"
  | "6m"
  | "year"
  | "all"
  | "custom";

export type DueWindow = "7d" | "14d" | "30d" | "expired";

export type ReportsFilter = {
  period?: ReportPeriod;
  from?: string;
  to?: string;
  mode?: string;
  dueWindow?: DueWindow;
  planId?: string;
  branchId?: string;
};

export type SalesCardRow = {
  id: string;
  memberId: string | null;
  memberName: string;
  memberCode: string | null;
  phone: string | null;
  photoUrl: string | null;
  amount: number;
  paidOn: string;
  mode: string;
  invoiceNumber: string;
  stillDue: number;
  planName: string | null;
  planType: "membership" | "pt";
};

export type DueCardRow = {
  id: string;
  memberId: string;
  memberName: string;
  memberCode: string;
  phone: string | null;
  photoUrl: string | null;
  planName: string | null;
  purchasedOn: string;
  expiresOn: string | null;
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  isPt: boolean;
};

export type ReportsData = {
  periodLabel: string;
  fromDate: string;
  toDate: string;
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
  trend12: { label: string; amount: number; registrations: number; expired: number }[];
  planDue: { name: string; phone: string | null; till: string; plan: string | null }[];
  ptDue: { name: string; expiry: string | null; balance: number }[];
  sourceBreakdown: { source: string; joins: number }[];
  heatmap: { day: string; hour: number; count: number }[];
  retention: number | null;
  expenseByCategory: { category: string; amount: number; count: number }[];
  planBreakdown: { id: string; name: string; members: number; revenue: number }[];
  duesList: {
    id: string;
    invoiceId: string;
    invoiceNo: string;
    memberName: string;
    phone: string | null;
    amount: number;
    dueDate: string;
    daysOverdue: number;
  }[];
  memberStatusBreakdown: { status: string; count: number }[];
  inactiveMembers: {
    id: string;
    name: string;
    phone: string | null;
    memberCode: string;
    lastCheckIn: string | null;
    daysInactive: number;
  }[];
  plans: { id: string; name: string }[];
  branches: { id: string; name: string }[];
  salesRows?: SalesCardRow[];
  dueCards?: DueCardRow[];
};

const VALID_MODES = new Set(["cash", "upi", "card", "netbanking", "bank_transfer", "cheque", "online"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function monthKey(offset: number): string {
  // Build from the IST date parts in UTC - parsing local midnight and slicing
  // the UTC ISO would return the previous month on the 1st in positive offsets.
  const [y, m] = todayIST().split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 - offset, 1));
  return d.toISOString().slice(0, 7);
}

export function resolveReportWindow(filter: ReportsFilter = {}): {
  period: ReportPeriod;
  from: string;
  to: string;
  label: string;
} {
  const today = todayIST();
  const period: ReportPeriod = filter.period ?? "month";

  if (period === "custom" && filter.from && filter.to && DATE_RE.test(filter.from) && DATE_RE.test(filter.to)) {
    const from = filter.from <= filter.to ? filter.from : filter.to;
    const to = filter.from <= filter.to ? filter.to : filter.from;
    return { period: "custom", from, to, label: `${from} to ${to}` };
  }
  if (period === "today") {
    return { period, from: today, to: today, label: "Today" };
  }
  if (period === "yesterday") {
    const y = addDays(today, -1);
    return { period, from: y, to: y, label: "Yesterday" };
  }
  if (period === "all") {
    return { period, from: "2020-01-01", to: today, label: "All time" };
  }
  if (period === "7d") {
    return { period, from: addDays(today, -6), to: today, label: "Last 7 days" };
  }
  if (period === "last_month") {
    const d = new Date(`${today.slice(0, 7)}-01T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - 1);
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth();
    const first = `${y}-${String(m + 1).padStart(2, "0")}-01`;
    const lastDay = new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10);
    return { period, from: first, to: lastDay, label: "Last month" };
  }
  if (period === "3m") {
    return { period, from: `${monthKey(2)}-01`, to: today, label: "Last 3 months" };
  }
  if (period === "6m") {
    return { period, from: `${monthKey(5)}-01`, to: today, label: "Last 6 months" };
  }
  if (period === "year") {
    return { period, from: `${today.slice(0, 4)}-01-01`, to: today, label: "This year" };
  }
  return { period: "month", from: `${today.slice(0, 7)}-01`, to: today, label: "This month" };
}

export async function getReports(
  gymId: string,
  filter: ReportsFilter = {}
): Promise<ReportsData> {
  const today = todayIST();
  const win = resolveReportWindow(filter);
  const dueWindow: DueWindow = filter.dueWindow ?? "14d";
  const modeFilter = filter.mode && VALID_MODES.has(filter.mode) ? filter.mode : null;
  const planFilter = filter.planId && UUID_RE.test(filter.planId) ? filter.planId : null;
  const branchFilter = filter.branchId && UUID_RE.test(filter.branchId) ? filter.branchId : null;

    const dayStartIso = new Date(`${today}T00:00:00+05:30`).toISOString();
    const fromStartDate = new Date(`${win.from}T00:00:00+05:30`);
    const toEndDate = new Date(`${win.to}T23:59:59+05:30`);
    const monthStart = `${today.slice(0, 7)}-01`;

  // All independent read groups share ONE tenant transaction. postgres.js
  // pipelines concurrent queries on the same connection, so this collapses
  // 10 × (BEGIN + set_config + COMMIT) round-trips into a single transaction
  // — ~2× faster on a remote database (see docs/PERFORMANCE.md).
  return withTenant(gymId, async (tx) => {
  const [optionsG, collectionsG, expensesG, membersG, duesG, leadsG, trendG, plansG, activityG, cardsG] =
    await Promise.all([
    (async () => {
    // Dropdown metadata
    const [planOptions, branchOptions] = await Promise.all([
      tx
        .select({ id: membershipPlans.id, name: membershipPlans.name })
        .from(membershipPlans)
        .where(eq(membershipPlans.gymId, gymId))
        .orderBy(asc(membershipPlans.name)),
      tx
        .select({ id: branches.id, name: branches.name })
        .from(branches)
        .where(eq(branches.gymId, gymId))
        .orderBy(asc(branches.name)),
    ]);
      return { planOptions, branchOptions };
    })(),
    (async () => {
    // Collection Today (respecting mode/branch if set)
    const todayConds = [
      gte(payments.paidAt, new Date(dayStartIso)),
      eq(payments.status, "paid"),
      eq(members.gymId, gymId),
    ];
    if (modeFilter) todayConds.push(eq(payments.mode, modeFilter as typeof payments.mode.enumValues[number]));
    if (branchFilter) todayConds.push(eq(members.branchId, branchFilter));

    // Collection in active date window
    const periodConds = [
      gte(payments.paidAt, fromStartDate),
      lte(payments.paidAt, toEndDate),
      eq(payments.status, "paid"),
      eq(members.gymId, gymId),
    ];
    if (modeFilter) periodConds.push(eq(payments.mode, modeFilter as typeof payments.mode.enumValues[number]));
    if (branchFilter) periodConds.push(eq(members.branchId, branchFilter));

    const [[todayRow], modeRows] = await Promise.all([
      tx
        .select({ v: sql<string>`coalesce(sum(${payments.amount}), 0)::text` })
        .from(payments)
        .innerJoin(members, eq(members.id, payments.memberId))
        .where(and(...todayConds)),
      tx
        .select({
          mode: payments.mode,
          v: sql<string>`coalesce(sum(${payments.amount}), 0)::text`,
        })
        .from(payments)
        .innerJoin(members, eq(members.id, payments.memberId))
        .where(and(...periodConds))
        .groupBy(payments.mode)
        .orderBy(desc(sql`sum(${payments.amount})`)),
    ]);

    const collectionPeriod = modeRows.reduce((s, r) => s + Number(r.v), 0);
      return { todayRow, modeRows, collectionPeriod };
    })(),
    (async () => {
    // Expenses in active date window + category breakdown
    const expConds = [gte(expenses.date, win.from), lte(expenses.date, win.to), eq(expenses.gymId, gymId)];
    if (modeFilter) expConds.push(eq(expenses.mode, modeFilter as typeof expenses.mode.enumValues[number]));
    if (branchFilter) expConds.push(eq(expenses.branchId, branchFilter));

    const expCatRows = await tx
      .select({
        category: expenses.category,
        amount: sql<string>`coalesce(sum(${expenses.amount}), 0)::text`,
        count: sql<number>`count(*)::int`,
      })
      .from(expenses)
      .where(and(...expConds))
      .groupBy(expenses.category)
      .orderBy(desc(sql`sum(${expenses.amount})`));

    const expensesPeriod = expCatRows.reduce((s, r) => s + Number(r.amount), 0);
      return { expCatRows, expensesPeriod };
    })(),
    (async () => {
    // Member status breakdown & joins in active window
    const memStatusConds = [eq(members.gymId, gymId), ...(branchFilter ? [eq(members.branchId, branchFilter)] : [])];
    const joinConds = [gte(members.joinedOn, win.from), lte(members.joinedOn, win.to), eq(members.gymId, gymId)];
    if (branchFilter) joinConds.push(eq(members.branchId, branchFilter));

    const [statusRows, [joinsRow]] = await Promise.all([
      tx
        .select({
          status: members.status,
          count: sql<number>`count(*)::int`,
        })
        .from(members)
        .where(memStatusConds.length ? and(...memStatusConds) : undefined)
        .groupBy(members.status),
      tx
        .select({ c: sql<number>`count(*)::int` })
        .from(members)
        .where(and(...joinConds)),
    ]);

    const activeMembers =
      statusRows.find((s) => s.status === "active")?.count ?? 0;
      return { statusRows, activeMembers, joinsRow };
    })(),
    (async () => {
    // Pending dues list + total
    const dueConds = [eq(dues.status, "pending"), eq(members.gymId, gymId), eq(invoices.gymId, gymId)];
    if (branchFilter) dueConds.push(eq(members.branchId, branchFilter));
    const dueRows = await tx
      .select({
        id: dues.id,
        invoiceId: dues.invoiceId,
        invoiceNo: invoices.invoiceNo,
        memberName: users.name,
        phone: users.phone,
        amount: dues.amount,
        dueDate: sql<string>`to_char(${dues.dueDate}, 'YYYY-MM-DD')`,
      })
      .from(dues)
      .innerJoin(invoices, eq(invoices.id, dues.invoiceId))
      .innerJoin(members, eq(members.id, invoices.memberId))
      .innerJoin(users, eq(users.id, members.userId))
      .where(and(...dueConds))
      .orderBy(asc(dues.dueDate));

    const duesPending = dueRows.reduce((s, d) => s + Number(d.amount), 0);
    const duesList = dueRows.slice(0, 15).map((d) => ({
      id: d.id,
      invoiceId: d.invoiceId,
      invoiceNo: d.invoiceNo,
      memberName: d.memberName,
      phone: d.phone,
      amount: Number(d.amount),
      dueDate: d.dueDate,
      daysOverdue: Math.max(0, daysBetween(d.dueDate, today)),
    }));
      return { dueRows, duesPending, duesList };
    })(),
    (async () => {
    // Leads
    const leadConds = [
      gte(leads.createdAt, fromStartDate),
      lte(leads.createdAt, toEndDate),
      eq(leads.gymId, gymId),
    ];
    const leadRows = await tx
      .select({ stage: leads.stage, c: sql<number>`count(*)::int` })
      .from(leads)
      .where(and(...leadConds))
      .groupBy(leads.stage);

    let leadTotal = 0;
    let leadJoined = 0;
    for (const r of leadRows) {
      leadTotal += r.c;
      if (r.stage === "joined") leadJoined = r.c;
    }
      return { leadRows, leadTotal, leadJoined };
    })(),
    (async () => {
    // 12-month collection, registrations, and expired memberships trends
    const twelveMonthsStartIso = new Date(`${monthKey(11)}-01T00:00:00+05:30`).toISOString();
    const twelveMonthsStartDate = `${monthKey(11)}-01`;
    const [trendRows, regRows, expiredTrendRows] = await Promise.all([
      tx.execute(sql`
        select
          to_char(date_trunc('month', paid_at at time zone 'Asia/Kolkata'), 'YYYY-MM') as label,
          coalesce(sum(amount), 0)::text as amount
        from payments p
        join members m on m.id = p.member_id
        where p.status = 'paid' and p.paid_at >= ${twelveMonthsStartIso}::timestamptz and m.gym_id = ${gymId}
        group by 1
        order by 1
      `),
      tx.execute(sql`
        select
          to_char(joined_on, 'YYYY-MM') as label,
          count(*)::int as c
        from members
        where gym_id = ${gymId} and deleted_at is null and joined_on >= ${twelveMonthsStartDate}::date
        group by 1
        order by 1
      `),
      tx.execute(sql`
        select
          to_char(s."end", 'YYYY-MM') as label,
          count(*)::int as c
        from subscriptions s
        join members m on m.id = s.member_id
        where m.gym_id = ${gymId} and s."end" >= ${twelveMonthsStartDate}::date and s."end" <= ${today}::date
        group by 1
        order by 1
      `),
    ]);
    const trendMap = new Map((trendRows as unknown as { label: string; amount: string }[]).map((r) => [r.label, Number(r.amount)]));
    const regMap = new Map((regRows as unknown as { label: string; c: number }[]).map((r) => [r.label, Number(r.c)]));
    const expMap = new Map((expiredTrendRows as unknown as { label: string; c: number }[]).map((r) => [r.label, Number(r.c)]));
    const trend12: { label: string; amount: number; registrations: number; expired: number }[] = [];
    for (let i = 11; i >= 0; i--) {
      const key = monthKey(i);
      trend12.push({
        label: key,
        amount: trendMap.get(key) ?? 0,
        registrations: regMap.get(key) ?? 0,
        expired: expMap.get(key) ?? 0,
      });
    }
    const trend = trend12.slice(-6).map(({ label, amount }) => ({ label, amount }));
      return { trend, trend12 };
    })(),
    (async () => {
    // Plan due / expiring window
    const planDueConds = [];
    if (dueWindow === "expired") {
      planDueConds.push(lte(subscriptions.end, today));
    } else {
      const days = dueWindow === "7d" ? 7 : dueWindow === "30d" ? 30 : 14;
      planDueConds.push(eq(subscriptions.status, "active"));
      planDueConds.push(gte(subscriptions.end, today));
      planDueConds.push(lte(subscriptions.end, addDays(today, days)));
    }
    if (planFilter) planDueConds.push(eq(subscriptions.planId, planFilter));
    if (branchFilter) planDueConds.push(eq(members.branchId, branchFilter));
    planDueConds.push(eq(members.gymId, gymId));

    // Plan-wise breakdown (active/recent subscriptions & estimated revenue)
    const planBreakConds = [gte(subscriptions.createdAt, fromStartDate), lte(subscriptions.createdAt, toEndDate)];
    if (planFilter) planBreakConds.push(eq(membershipPlans.id, planFilter));
    if (branchFilter) planBreakConds.push(eq(members.branchId, branchFilter));

    const [planDueRows, planBreakRows, ptDueRows, sourceRows] = await Promise.all([
      tx
        .select({
          name: users.name,
          phone: users.phone,
          till: sql<string>`to_char(${subscriptions.end}, 'YYYY-MM-DD')`,
          plan: membershipPlans.name,
        })
        .from(subscriptions)
        .innerJoin(members, eq(members.id, subscriptions.memberId))
        .innerJoin(users, eq(users.id, members.userId))
        .leftJoin(membershipPlans, eq(membershipPlans.id, subscriptions.planId))
        .where(and(...planDueConds))
        .orderBy(dueWindow === "expired" ? desc(subscriptions.end) : asc(subscriptions.end))
        .limit(15),
      tx
        .select({
          id: membershipPlans.id,
          name: membershipPlans.name,
          members: sql<number>`count(distinct ${subscriptions.memberId})::int`,
          revenue: sql<string>`coalesce(sum(case when ${subscriptions.id} is not null then ${membershipPlans.price} + ${membershipPlans.joiningFee} else 0 end), 0)::text`,
        })
        .from(membershipPlans)
        .leftJoin(
          subscriptions,
          and(
            eq(subscriptions.planId, membershipPlans.id),
            gte(subscriptions.start, win.from),
            lte(subscriptions.start, win.to)
          )
        )
        .leftJoin(members, eq(members.id, subscriptions.memberId))
        .where(
          planFilter
            ? and(eq(membershipPlans.id, planFilter), eq(membershipPlans.gymId, gymId))
            : eq(membershipPlans.gymId, gymId)
        )
        .groupBy(membershipPlans.id, membershipPlans.name)
        .orderBy(desc(sql`coalesce(sum(case when ${subscriptions.id} is not null then ${membershipPlans.price} + ${membershipPlans.joiningFee} else 0 end), 0)`)),
      tx
        .select({
          name: users.name,
          expiry: ptPacks.expiry,
          total: ptPacks.sessionsTotal,
          used: ptPacks.sessionsUsed,
        })
        .from(ptPacks)
        .innerJoin(members, eq(members.id, ptPacks.memberId))
        .innerJoin(users, eq(users.id, members.userId))
        .where(eq(members.gymId, gymId))
        .orderBy(asc(ptPacks.expiry))
        .limit(10),
      tx
        .select({
          source: sql<string>`coalesce(nullif(${members.source}, ''), 'walk-in')`,
          c: sql<number>`count(*)::int`,
        })
        .from(members)
        .where(
          branchFilter
            ? and(eq(members.branchId, branchFilter), eq(members.gymId, gymId))
            : eq(members.gymId, gymId)
        )
        .groupBy(sql`coalesce(nullif(${members.source}, ''), 'walk-in')`)
        .orderBy(desc(sql`count(*)`)),
    ]);
      return { planDueRows, planBreakRows, ptDueRows, sourceRows };
    })(),
    (async () => {
    const cutoffIso = new Date(Date.now() - 7 * 86400000).toISOString();
    const [heatRows, inactiveRows, retentionRows] = await Promise.all([
      // Peak hours heatmap (last 28 days)
      tx.execute(sql`
        select
          extract(dow from ${attendance.checkIn} at time zone 'Asia/Kolkata')::int as dow,
          extract(hour from ${attendance.checkIn} at time zone 'Asia/Kolkata')::int as hour,
          count(*)::int as c
        from ${attendance}
        join ${members} m on m.id = ${attendance.memberId}
        where ${attendance.checkIn} >= ${new Date(Date.now() - 28 * 86400000).toISOString()}::timestamptz
          and m.gym_id = ${gymId}
        group by 1, 2
        order by 1, 2
      `),
      // Churn / Inactive active members (no check-in in last 7 days)
      tx.execute(sql`
        select
          m.id,
          u.name,
          u.phone,
          m.member_code as "memberCode",
          max(a.check_in)::text as "lastCheckIn"
        from members m
        join users u on u.id = m.user_id
        left join attendance a on a.member_id = m.id
        where m.status = 'active' and m.gym_id = ${gymId}
        group by m.id, u.name, u.phone, m.member_code, m.joined_on
        having (max(a.check_in) is null and m.joined_on <= ${addDays(today, -7)})
           or max(a.check_in) < ${cutoffIso}::timestamptz
        order by max(a.check_in) asc nulls first
        limit 12
      `),
      // Retention
      tx.execute(sql`
        select
          (select count(*)::int from subscriptions s join members m on m.id = s.member_id
            where s."start" >= ${monthStart} and s.parent_sub_id is not null and m.gym_id = ${gymId}) as renewed,
          (select count(*)::int from subscriptions s join members m on m.id = s.member_id
            where s."end" >= ${monthStart} and s."end" <= ${today} and s.status = 'expired' and m.gym_id = ${gymId}) as expired
      `),
    ]);
    const DOW_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const heatmap = (heatRows as unknown as { dow: number; hour: number; c: number }[]).map((r) => ({
      day: DOW_NAMES[r.dow] ?? "Mon",
      hour: r.hour,
      count: r.c,
    }));

    const inactiveMembers = (inactiveRows as unknown as {
      id: string;
      name: string;
      phone: string | null;
      memberCode: string;
      lastCheckIn: string | null;
    }[]).map((r) => ({
      id: r.id,
      name: r.name,
      phone: r.phone,
      memberCode: r.memberCode,
      lastCheckIn: r.lastCheckIn ? r.lastCheckIn.slice(0, 10) : null,
      daysInactive: r.lastCheckIn ? Math.max(7, daysBetween(r.lastCheckIn.slice(0, 10), today)) : 7,
    }));

    const retentionRow = (retentionRows as unknown as { renewed: number; expired: number }[])[0];
    const retention =
      (retentionRow?.expired ?? 0) > 0
        ? Math.round(((retentionRow?.renewed ?? 0) / (retentionRow?.expired ?? 1)) * 100)
        : null;
      return { heatmap, inactiveMembers, retention };
    })(),
    (async () => {
      // Card data used to run 5 correlated subqueries PER ROW (still-due,
      // plan name, PT flag) — ~4.6s for the sales cards alone on the remote
      // DB. Now the base rows and the lookup maps are fetched as 5 parallel
      // set queries and joined in memory.
      const [rawSales, rawDues, subRows, ptRows, pendingDueRows] = await Promise.all([
        tx
          .select({
            id: payments.id,
            invoiceId: payments.invoiceId,
            memberId: invoices.memberId,
            memberName: sql<string>`coalesce(${users.name}, 'Walk-in')`,
            memberCode: members.memberCode,
            phone: users.phone,
            photoUrl: users.photoUrl,
            amount: payments.amount,
            paidOn: sql<string>`to_char(${payments.paidAt} AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')`,
            mode: payments.mode,
            invoiceNumber: invoices.invoiceNo,
            notes: invoices.notes,
          })
          .from(payments)
          .innerJoin(invoices, eq(invoices.id, payments.invoiceId))
          .leftJoin(members, eq(members.id, invoices.memberId))
          .leftJoin(users, eq(users.id, members.userId))
          .where(
            and(
              eq(invoices.gymId, gymId),
              gte(payments.paidAt, fromStartDate),
              lte(payments.paidAt, toEndDate),
              ...(modeFilter ? [eq(payments.mode, modeFilter as never)] : []),
              ...(branchFilter ? [eq(members.branchId, branchFilter)] : [])
            )
          )
          .orderBy(desc(payments.paidAt))
          .limit(180),
        tx
          .select({
            id: dues.id,
            memberId: members.id,
            memberName: users.name,
            memberCode: members.memberCode,
            phone: users.phone,
            photoUrl: users.photoUrl,
            totalAmount: invoices.total,
            dueAmount: dues.amount,
            purchasedOn: sql<string>`to_char(${invoices.issuedAt} AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')`,
            notes: invoices.notes,
          })
          .from(dues)
          .innerJoin(invoices, eq(invoices.id, dues.invoiceId))
          .innerJoin(members, eq(members.id, invoices.memberId))
          .innerJoin(users, eq(users.id, members.userId))
          .where(
            and(
              eq(invoices.gymId, gymId),
              eq(dues.status, "pending"),
              ...(branchFilter ? [eq(members.branchId, branchFilter)] : [])
            )
          )
          .orderBy(desc(invoices.issuedAt))
          .limit(200),
        // Latest subscription per member (plan name, PT flag, latest end date)
        tx
          .select({
            memberId: subscriptions.memberId,
            planName: membershipPlans.name,
            planType: membershipPlans.type,
            end: subscriptions.end,
          })
          .from(subscriptions)
          .innerJoin(members, eq(members.id, subscriptions.memberId))
          .leftJoin(membershipPlans, eq(membershipPlans.id, subscriptions.planId))
          .where(eq(members.gymId, gymId))
          .orderBy(desc(subscriptions.end)),
        tx
          .select({ memberId: ptPacks.memberId })
          .from(ptPacks)
          .innerJoin(members, eq(members.id, ptPacks.memberId))
          .where(eq(members.gymId, gymId)),
        tx
          .select({
            invoiceId: dues.invoiceId,
            amount: sql<string>`sum(${dues.amount})::text`,
          })
          .from(dues)
          .innerJoin(invoices, eq(invoices.id, dues.invoiceId))
          .where(and(eq(invoices.gymId, gymId), eq(dues.status, "pending")))
          .groupBy(dues.invoiceId),
      ]);

      const hasPtPlan = (type: string | null, name: string | null) =>
        type === "pt" || type === "personal_training" || /(^|[^a-z])pt([^a-z]|$)|personal/i.test(name ?? "");
      const latestSub = new Map<string, { planName: string | null; isPt: boolean; end: string }>();
      for (const s of subRows) {
        if (latestSub.has(s.memberId)) continue;
        latestSub.set(s.memberId, {
          planName: s.planName,
          isPt: hasPtPlan(s.planType, s.planName),
          end: s.end,
        });
      }
      const ptMembers = new Set(ptRows.map((r) => r.memberId));
      const pendingByInvoice = new Map(pendingDueRows.map((r) => [r.invoiceId, Number(r.amount)]));

      const salesRows: SalesCardRow[] = rawSales.map((r) => {
        const sub = r.memberId ? latestSub.get(r.memberId) : undefined;
        return {
          id: r.id,
          memberId: r.memberId,
          memberName: r.memberName,
          memberCode: r.memberCode,
          phone: r.phone,
          photoUrl: r.photoUrl,
          amount: Number(r.amount),
          paidOn: r.paidOn,
          mode: r.mode,
          invoiceNumber: r.invoiceNumber,
          stillDue: (r.invoiceId ? pendingByInvoice.get(r.invoiceId) : 0) ?? 0,
          planName: sub?.planName ?? r.notes ?? null,
          planType: sub?.isPt ? "pt" : "membership",
        };
      });

      const dueCards: DueCardRow[] = rawDues.map((r) => {
        const total = Number(r.totalAmount);
        const due = Number(r.dueAmount);
        const sub = latestSub.get(r.memberId);
        return {
          id: r.id,
          memberId: r.memberId,
          memberName: r.memberName,
          memberCode: r.memberCode,
          phone: r.phone,
          photoUrl: r.photoUrl,
          planName: sub?.planName ?? r.notes ?? null,
          purchasedOn: r.purchasedOn,
          expiresOn: sub?.end ?? null,
          totalAmount: total,
          paidAmount: Math.max(0, total - due),
          dueAmount: due,
          isPt: sub?.isPt || ptMembers.has(r.memberId),
        };
      });

      return { salesRows, dueCards };
    })(),
    ]);
  const { planOptions, branchOptions } = optionsG;
  const { todayRow, modeRows, collectionPeriod } = collectionsG;
  const { expCatRows, expensesPeriod } = expensesG;
  const { statusRows, activeMembers, joinsRow } = membersG;
  const { dueRows, duesPending, duesList } = duesG;
  const { leadRows, leadTotal, leadJoined } = leadsG;
  const { trend, trend12 } = trendG;
  const { planDueRows, planBreakRows, ptDueRows, sourceRows } = plansG;
  const { heatmap, inactiveMembers, retention } = activityG;
  const { salesRows, dueCards } = cardsG;

    return {
      periodLabel: win.label,
      fromDate: win.from,
      toDate: win.to,
      collectionToday: Number(todayRow?.v ?? 0),
      collectionMonth: collectionPeriod,
      expensesMonth: expensesPeriod,
      profitMonth: collectionPeriod - expensesPeriod,
      activeMembers,
      newJoinsMonth: joinsRow?.c ?? 0,
      duesPending,
      leadTotal,
      leadJoined,
      leadConversion: leadTotal > 0 ? Math.round((leadJoined / leadTotal) * 100) : 0,
      byMode: modeRows.map((r) => ({ label: r.mode, amount: Number(r.v) })),
      trend,
      trend12,
      planDue: planDueRows.map((r) => ({
        name: r.name,
        phone: r.phone,
        till: r.till,
        plan: r.plan,
      })),
      ptDue: ptDueRows.map((r) => ({
        name: r.name,
        expiry: r.expiry,
        balance: Math.max(0, r.total - r.used),
      })),
      sourceBreakdown: sourceRows.map((r) => ({ source: r.source, joins: r.c })),
      heatmap,
      retention,
      expenseByCategory: expCatRows.map((e) => ({
        category: e.category,
        amount: Number(e.amount),
        count: e.count,
      })),
      planBreakdown: planBreakRows.map((p) => ({
        id: p.id,
        name: p.name,
        members: p.members,
        revenue: Number(p.revenue),
      })),
      duesList,
      memberStatusBreakdown: statusRows.map((s) => ({
        status: s.status,
        count: s.count,
      })),
      inactiveMembers,
      plans: planOptions,
      branches: branchOptions,
      salesRows,
      dueCards,
    };
  });
}

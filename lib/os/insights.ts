import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { withTenant } from "@/lib/db/client";
import {
  attendance,
  bodyMetrics,
  dues,
  invoices,
  members,
  referrals,
  subscriptions,
  users,
  workoutSets,
  workoutSessions,
} from "@/lib/db/schema";
import { formatINR } from "./format";
import { addDays, daysBetween, todayIST } from "./membership";

/* ------------------------------------------------------------------ */
/* Referrals                                                           */
/* ------------------------------------------------------------------ */

export type ReferralRow = {
  id: string;
  referrerName: string;
  referrerCode: string;
  referredName: string;
  referredCode: string;
  status: string;
  reward: string | null;
  createdAt: string;
};

export async function listReferrals(gymId: string): Promise<ReferralRow[]> {
  const referrer = alias(members, "referrer");
  const referred = alias(members, "referred");
  const referrerUser = alias(users, "referrer_user");
  const referredUser = alias(users, "referred_user");
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: referrals.id,
        referrerName: referrerUser.name,
        referrerCode: referrer.memberCode,
        referredName: referredUser.name,
        referredCode: referred.memberCode,
        status: referrals.status,
        rewardJson: referrals.rewardJson,
        createdAt: referrals.createdAt,
      })
      .from(referrals)
      .innerJoin(referrer, eq(referrer.id, referrals.referrerId))
      .innerJoin(referred, eq(referred.id, referrals.referredId))
      .leftJoin(referrerUser, eq(referrerUser.id, referrer.userId))
      .leftJoin(referredUser, eq(referredUser.id, referred.userId))
      .where(eq(referrer.gymId, gymId))
      .orderBy(desc(referrals.createdAt))
      .limit(200);

    return rows.map((r) => ({
      id: r.id,
      referrerName: r.referrerName ?? "—",
      referrerCode: r.referrerCode,
      referredName: r.referredName ?? "—",
      referredCode: r.referredCode,
      status: r.status,
      reward: r.rewardJson ? JSON.stringify(r.rewardJson) : null,
      createdAt: r.createdAt.toISOString(),
    }));
  });
}

/* ------------------------------------------------------------------ */
/* Progress                                                            */
/* ------------------------------------------------------------------ */

export type ProgressRow = {
  memberId: string;
  name: string;
  memberCode: string;
  startWeight: number | null;
  latestWeight: number | null;
  changeKg: number | null;
  waist: number | null;
  lastLogged: string | null;
  prs: number;
};

export async function listProgress(gymId: string): Promise<ProgressRow[]> {
  return withTenant(gymId, async (tx) => {
    const memberRows = await tx
      .select({ id: members.id, name: users.name, code: members.memberCode })
      .from(members)
      .leftJoin(users, eq(users.id, members.userId))
      .where(eq(members.gymId, gymId))
      .orderBy(asc(users.name));

    const metrics = await tx
      .select({
        memberId: bodyMetrics.memberId,
        date: bodyMetrics.date,
        weight: bodyMetrics.weightKg,
        waist: bodyMetrics.waistCm,
      })
      .from(bodyMetrics)
      .orderBy(asc(bodyMetrics.date));

    const prRows = await tx
      .select({
        memberId: workoutSessions.memberId,
        n: sql<number>`count(*)::int`,
      })
      .from(workoutSets)
      .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSets.sessionId))
      .where(eq(workoutSets.isPr, true))
      .groupBy(workoutSessions.memberId);
    const prMap = new Map(prRows.map((p) => [p.memberId, Number(p.n)]));

    return memberRows.map((m) => {
      const own = metrics.filter((x) => x.memberId === m.id);
      const first = own[0];
      const latest = own[own.length - 1];
      const startW = first?.weight != null ? Number(first.weight) : null;
      const latestW = latest?.weight != null ? Number(latest.weight) : null;
      return {
        memberId: m.id,
        name: m.name ?? "—",
        memberCode: m.code,
        startWeight: startW,
        latestWeight: latestW,
        changeKg: startW != null && latestW != null ? Math.round((latestW - startW) * 10) / 10 : null,
        waist: latest?.waist != null ? Number(latest.waist) : null,
        lastLogged: latest?.date ?? null,
        prs: prMap.get(m.id) ?? 0,
      };
    });
  });
}

/* ------------------------------------------------------------------ */
/* Churn risk & retention                                              */
/* ------------------------------------------------------------------ */

export type ChurnRow = {
  memberId: string;
  name: string;
  phone: string | null;
  status: string;
  daysSinceVisit: number | null;
  planEnd: string | null;
  duesPending: number;
  risk: number;
  reasons: string[];
};

export async function listChurnRisk(gymId: string): Promise<ChurnRow[]> {
  const today = todayIST();
  return withTenant(gymId, async (tx) => {
    const memberRows = await tx
      .select({
        id: members.id,
        name: users.name,
        phone: users.phone,
        status: members.status,
      })
      .from(members)
      .leftJoin(users, eq(users.id, members.userId))
      .where(eq(members.gymId, gymId));

    const visits = await tx
      .select({
        memberId: attendance.memberId,
        last: sql<string>`max(${attendance.checkIn})::text`,
      })
      .from(attendance)
      .groupBy(attendance.memberId);
    const visitMap = new Map(visits.map((v) => [v.memberId, v.last]));

    const subs = await tx
      .select({
        memberId: subscriptions.memberId,
        end: subscriptions.end,
        status: subscriptions.status,
      })
      .from(subscriptions)
      .orderBy(desc(subscriptions.end));
    const subMap = new Map<string, { end: string; status: string }>();
    for (const s of subs) if (!subMap.has(s.memberId)) subMap.set(s.memberId, { end: s.end, status: s.status });

    const duesRows = await tx
      .select({
        memberId: invoices.memberId,
        pending: sql<string>`coalesce(sum(${dues.amount}), 0)::text`,
      })
      .from(dues)
      .innerJoin(invoices, eq(invoices.id, dues.invoiceId))
      .where(eq(dues.status, "pending"))
      .groupBy(invoices.memberId);
    const duesMap = new Map(duesRows.map((d) => [String(d.memberId), Number(d.pending)]));

    return memberRows
      .map((m) => {
        const lastVisit = visitMap.get(m.id) ?? null;
        const daysSinceVisit = lastVisit
          ? Math.max(0, daysBetween(lastVisit.slice(0, 10), today))
          : null;
        const sub = subMap.get(m.id) ?? null;
        const duesPending = duesMap.get(m.id) ?? 0;
        let risk = 0;
        const reasons: string[] = [];
        if (daysSinceVisit == null) {
          risk += 30;
          reasons.push("no visits logged");
        } else if (daysSinceVisit >= 21) {
          risk += 40;
          reasons.push(`${daysSinceVisit} days since last visit`);
        } else if (daysSinceVisit >= 10) {
          risk += 22;
          reasons.push(`${daysSinceVisit} din se absent`);
        }
        if (sub) {
          const left = daysBetween(today, sub.end);
          if (left < 0) {
            risk += 30;
            reasons.push("plan expired");
          } else if (left <= 7) {
            risk += 16;
            reasons.push(`plan ${left} din me khatam`);
          }
        } else {
          risk += 18;
          reasons.push("no active plan");
        }
        if (duesPending > 0) {
          risk += 20;
          reasons.push(`${formatINR(duesPending)} dues`);
        }
        if (m.status === "blocked" || m.status === "inactive" || m.status === "cancelled") {
          risk += 25;
          reasons.push(`status ${m.status}`);
        }
        return {
          memberId: m.id,
          name: m.name ?? "—",
          phone: m.phone ?? null,
          status: m.status,
          daysSinceVisit,
          planEnd: sub?.end ?? null,
          duesPending,
          risk: Math.min(100, risk),
          reasons,
        };
      })
      .filter((r) => r.risk >= 20)
      .sort((a, b) => b.risk - a.risk);
  });
}

export type RetentionStats = {
  active: number;
  expired: number;
  trial: number;
  total: number;
  expiring30: number;
  retentionRate: number | null;
  avgVisits30: number;
  renewals: { memberId: string; name: string; planEnd: string; daysLeft: number }[];
};

export async function getRetentionStats(gymId: string): Promise<RetentionStats> {
  const today = todayIST();
  const in30 = addDays(today, 30);
  return withTenant(gymId, async (tx) => {
    const statusRows = await tx
      .select({ status: members.status, n: sql<number>`count(*)::int` })
      .from(members)
      .where(eq(members.gymId, gymId))
      .groupBy(members.status);
    const total = statusRows.reduce((a, r) => a + Number(r.n), 0);
    const active = statusRows.filter((r) => r.status === "active").reduce((a, r) => a + Number(r.n), 0);
    const expired = statusRows.filter((r) => r.status === "expired").reduce((a, r) => a + Number(r.n), 0);
    const trial = statusRows.filter((r) => r.status === "trial").reduce((a, r) => a + Number(r.n), 0);

    const upcoming = await tx
      .select({
        memberId: subscriptions.memberId,
        name: users.name,
        end: subscriptions.end,
      })
      .from(subscriptions)
      .innerJoin(members, eq(members.id, subscriptions.memberId))
      .leftJoin(users, eq(users.id, members.userId))
      .where(and(eq(subscriptions.status, "active"), gte(subscriptions.end, today)))
      .orderBy(asc(subscriptions.end));

    const twentyDaysAgo = new Date(Date.now() - 30 * 86400000);
    const [visitRow] = await tx
      .select({
        visits: sql<number>`count(*)::int`,
        members: sql<number>`count(distinct ${attendance.memberId})::int`,
      })
      .from(attendance)
      .where(gte(attendance.checkIn, twentyDaysAgo));

    const renewals = upcoming
      .filter((u) => u.end <= in30)
      .map((u) => ({
        memberId: u.memberId,
        name: u.name ?? "—",
        planEnd: u.end,
        daysLeft: daysBetween(today, u.end),
      }));

    const denominator = active + expired;
    return {
      active,
      expired,
      trial,
      total,
      expiring30: renewals.length,
      retentionRate: denominator > 0 ? Math.round((active / denominator) * 100) : null,
      avgVisits30:
        Number(visitRow?.members ?? 0) > 0
          ? Math.round((Number(visitRow?.visits ?? 0) / Number(visitRow?.members ?? 1)) * 10) / 10
          : 0,
      renewals,
    };
  });
}

/* ------------------------------------------------------------------ */
/* Challenges / leaderboards                                           */
/* ------------------------------------------------------------------ */

export type LeaderRow = {
  memberId: string;
  name: string;
  memberCode: string;
  visits: number;
  prs: number;
};

export async function listAttendanceLeaders(gymId: string, days = 30): Promise<LeaderRow[]> {
  const since = new Date(Date.now() - days * 86400000);
  return withTenant(gymId, async (tx) => {
    const visitRows = await tx
      .select({
        memberId: attendance.memberId,
        visits: sql<number>`count(*)::int`,
      })
      .from(attendance)
      .where(gte(attendance.checkIn, since))
      .groupBy(attendance.memberId);

    const prRows = await tx
      .select({
        memberId: workoutSessions.memberId,
        prs: sql<number>`count(*)::int`,
      })
      .from(workoutSets)
      .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSets.sessionId))
      .where(and(eq(workoutSets.isPr, true), gte(workoutSessions.createdAt, since)))
      .groupBy(workoutSessions.memberId);

    const ids = Array.from(new Set([...visitRows, ...prRows].map((r) => r.memberId)));
    if (ids.length === 0) return [];
    const names = await tx
      .select({ id: members.id, name: users.name, code: members.memberCode })
      .from(members)
      .leftJoin(users, eq(users.id, members.userId))
      .where(inArray(members.id, ids));
    const nameMap = new Map(names.map((n) => [n.id, n]));
    const visitMap = new Map(visitRows.map((v) => [v.memberId, Number(v.visits)]));
    const prMap = new Map(prRows.map((p) => [p.memberId, Number(p.prs)]));

    return ids
      .map((id) => ({
        memberId: id,
        name: nameMap.get(id)?.name ?? "—",
        memberCode: nameMap.get(id)?.code ?? "—",
        visits: visitMap.get(id) ?? 0,
        prs: prMap.get(id) ?? 0,
      }))
      .sort((a, b) => b.visits - a.visits || b.prs - a.prs)
      .slice(0, 25);
  });
}

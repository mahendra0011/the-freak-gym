import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import {
  attendance,
  challengeParticipants,
  challenges,
  healthSamples,
  members,
  users,
  wellnessLogs,
  workoutSets,
  workoutSessions,
} from "@/lib/db/schema";
import { todayIST } from "./membership";
import { monthlyChallengeTemplates } from "./gamification";

export type ChallengeMetric = "visits" | "prs" | "steps" | "plank";

export function metricLabel(metric: string): string {
  if (metric === "steps") return "Steps";
  if (metric === "plank") return "Plank (sec)";
  if (metric === "prs") return "PRs";
  return "Visits";
}

export class ChallengeError extends Error {}

export type ChallengeRow = {
  id: string;
  title: string;
  description: string | null;
  metric: ChallengeMetric;
  startsOn: string;
  endsOn: string;
  status: "upcoming" | "live" | "ended";
  leaderName: string | null;
  leaderValue: number;
  participants: number;
};

export type ChallengeLeaderRow = {
  memberId: string;
  name: string;
  memberCode: string;
  value: number;
};

function statusOf(startsOn: string, endsOn: string): ChallengeRow["status"] {
  const today = todayIST();
  if (today < startsOn) return "upcoming";
  if (today > endsOn) return "ended";
  return "live";
}

export async function createChallenge(
  gymId: string,
  createdBy: string,
  input: { title: string; description?: string; metric: ChallengeMetric; startsOn: string; endsOn: string }
): Promise<{ id: string }> {
  if (input.endsOn < input.startsOn) throw new Error("End date must be after start date");
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .insert(challenges)
      .values({
        gymId,
        title: input.title.trim().slice(0, 120),
        description: input.description?.trim().slice(0, 500) || null,
        metric: input.metric,
        startsOn: input.startsOn,
        endsOn: input.endsOn,
        createdBy,
      })
      .returning({ id: challenges.id });
    return { id: row.id };
  });
}

export async function deleteChallenge(gymId: string, challengeId: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const deleted = await tx
      .delete(challenges)
      .where(and(eq(challenges.id, challengeId), eq(challenges.gymId, gymId)))
      .returning({ id: challenges.id });
    if (!deleted.length) throw new Error("Challenge not found");
  });
}

async function metricCounts(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tx: any,
  gymId: string,
  metric: ChallengeMetric,
  startsOn: string,
  endsOn: string
): Promise<Map<string, number>> {
  const start = new Date(`${startsOn}T00:00:00+05:30`);
  const end = new Date(`${endsOn}T23:59:59+05:30`);
  if (metric === "visits") {
    const rows = (await tx
      .select({ memberId: attendance.memberId, c: sql<number>`count(*)::int` })
      .from(attendance)
      .innerJoin(members, eq(members.id, attendance.memberId))
      .where(
        and(
          eq(members.gymId, gymId),
          gte(attendance.checkIn, start),
          lte(attendance.checkIn, end)
        )
      )
      .groupBy(attendance.memberId)) as { memberId: string; c: number }[];
    return new Map(rows.map((r) => [r.memberId, Number(r.c)]));
  }
  if (metric === "steps" || metric === "plank") {
    if (metric === "steps") {
      const rows = (await tx
        .select({
          memberId: healthSamples.memberId,
          total: sql<number>`coalesce(sum(${healthSamples.steps}), 0)::int`,
        })
        .from(healthSamples)
        .innerJoin(members, eq(members.id, healthSamples.memberId))
        .where(
          and(
            eq(members.gymId, gymId),
            gte(healthSamples.date, startsOn),
            lte(healthSamples.date, endsOn)
          )
        )
        .groupBy(healthSamples.memberId)) as { memberId: string; total: number }[];
      return new Map(rows.map((r) => [r.memberId, Number(r.total)]));
    }
    const rows = (await tx
      .select({
        memberId: wellnessLogs.memberId,
        total: sql<number>`coalesce(sum(${wellnessLogs.plankSec}), 0)::int`,
      })
      .from(wellnessLogs)
      .innerJoin(members, eq(members.id, wellnessLogs.memberId))
      .where(
        and(
          eq(members.gymId, gymId),
          gte(wellnessLogs.date, startsOn),
          lte(wellnessLogs.date, endsOn)
        )
      )
      .groupBy(wellnessLogs.memberId)) as { memberId: string; total: number }[];
    return new Map(rows.map((r) => [r.memberId, Number(r.total)]));
  }
  const rows = (await tx
    .select({ memberId: workoutSessions.memberId, c: sql<number>`count(*)::int` })
    .from(workoutSets)
    .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSets.sessionId))
    .innerJoin(members, eq(members.id, workoutSessions.memberId))
    .where(
      and(
        eq(members.gymId, gymId),
        eq(workoutSets.isPr, true),
        gte(workoutSessions.createdAt, start),
        lte(workoutSessions.createdAt, end)
      )
    )
    .groupBy(workoutSessions.memberId)) as { memberId: string; c: number }[];
  return new Map(rows.map((r) => [r.memberId, Number(r.c)]));
}

/** Member ids that explicitly joined this challenge. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function participantIds(tx: any, challengeId: string): Promise<string[]> {
  const rows = (await tx
    .select({ memberId: challengeParticipants.memberId })
    .from(challengeParticipants)
    .where(eq(challengeParticipants.challengeId, challengeId))) as { memberId: string }[];
  return rows.map((r) => r.memberId);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function namesById(tx: any, ids: string[]): Promise<Map<string, { name: string; memberCode: string }>> {
  const map = new Map<string, { name: string; memberCode: string }>();
  if (ids.length === 0) return map;
  const rows = (await tx
    .select({ id: members.id, name: users.name, code: members.memberCode })
    .from(members)
    .leftJoin(users, eq(users.id, members.userId))
    .where(sql`${members.id} in (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})`)) as {
    id: string;
    name: string | null;
    code: string;
  }[];
  for (const r of rows) map.set(r.id, { name: r.name ?? "Member", memberCode: r.code });
  return map;
}

export async function listChallenges(gymId: string): Promise<ChallengeRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select()
      .from(challenges)
      .where(eq(challenges.gymId, gymId))
      .orderBy(desc(challenges.startsOn), desc(challenges.createdAt))
      .limit(20);

    const out: ChallengeRow[] = [];
    for (const c of rows) {
      const joined = await participantIds(tx, c.id);
      const counts = await metricCounts(tx, gymId, c.metric as ChallengeMetric, c.startsOn, c.endsOn);
      let leaderName: string | null = null;
      let leaderValue = 0;
      if (joined.length > 0) {
        const names = await namesById(tx, joined);
        for (const mid of joined) {
          const v = counts.get(mid) ?? 0;
          if (leaderName == null || v > leaderValue) {
            leaderValue = v;
            leaderName = names.get(mid)?.name ?? "Member";
          }
        }
      }
      out.push({
        id: c.id,
        title: c.title,
        description: c.description,
        metric: c.metric as ChallengeMetric,
        startsOn: c.startsOn,
        endsOn: c.endsOn,
        status: statusOf(c.startsOn, c.endsOn),
        leaderName,
        leaderValue,
        participants: joined.length,
      });
    }
    return out;
  });
}

/** Leaderboard ranks only members who joined the challenge. */
export async function getChallengeLeaders(
  gymId: string,
  challengeId: string,
  limit = 15
): Promise<ChallengeLeaderRow[]> {
  return withTenant(gymId, async (tx) => {
    const [c] = await tx
      .select()
      .from(challenges)
      .where(and(eq(challenges.id, challengeId), eq(challenges.gymId, gymId)))
      .limit(1);
    if (!c) return [];
    const joined = await participantIds(tx, c.id);
    if (joined.length === 0) return [];
    const counts = await metricCounts(tx, gymId, c.metric as ChallengeMetric, c.startsOn, c.endsOn);
    const names = await namesById(tx, joined);
    return joined
      .map((id) => ({
        memberId: id,
        name: names.get(id)?.name ?? "Member",
        memberCode: names.get(id)?.memberCode ?? "",
        value: counts.get(id) ?? 0,
      }))
      .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name))
      .slice(0, limit);
  });
}

export type MemberChallengeView = ChallengeRow & {
  myValue: number;
  myRank: number | null;
  joined: boolean;
};

export async function listActiveChallengesForMember(
  gymId: string,
  memberId: string
): Promise<MemberChallengeView[]> {
  const all = await listChallenges(gymId);
  // Live challenges plus upcoming ones (members can see what's starting).
  const active = all.filter((c) => c.status === "live" || c.status === "upcoming");
  const out: MemberChallengeView[] = [];
  for (const c of active) {
    const leaders = await getChallengeLeaders(gymId, c.id, 500);
    const mine = leaders.find((l) => l.memberId === memberId);
    const joined = mine != null;
    out.push({
      ...c,
      joined,
      myValue: mine?.value ?? 0,
      myRank: mine ? leaders.findIndex((l) => l.memberId === memberId) + 1 : null,
    });
  }
  return out;
}

export async function joinChallenge(gymId: string, memberId: string, challengeId: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [c] = await tx
      .select({ id: challenges.id, endsOn: challenges.endsOn })
      .from(challenges)
      .where(and(eq(challenges.id, challengeId), eq(challenges.gymId, gymId)))
      .limit(1);
    if (!c) throw new ChallengeError("Challenge not found");
    if (todayIST() > c.endsOn) throw new ChallengeError("This challenge has already ended");
    await tx
      .insert(challengeParticipants)
      .values({ challengeId, memberId })
      .onConflictDoNothing();
  });
}

export async function leaveChallenge(gymId: string, memberId: string, challengeId: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const [c] = await tx
      .select({ id: challenges.id })
      .from(challenges)
      .where(and(eq(challenges.id, challengeId), eq(challenges.gymId, gymId)))
      .limit(1);
    if (!c) throw new ChallengeError("Challenge not found");
    await tx
      .delete(challengeParticipants)
      .where(
        and(
          eq(challengeParticipants.challengeId, challengeId),
          eq(challengeParticipants.memberId, memberId)
        )
      );
  });
}

/**
 * Create the monthly gym challenges (Plank-off + 10K Steps) for the current
 * month if they do not exist yet. Idempotent and safe to call on page load.
 */
export async function ensureMonthlyChallenges(gymId: string): Promise<void> {
  const today = todayIST();
  const templates = monthlyChallengeTemplates(today);
  try {
    await withTenant(gymId, async (tx) => {
      for (const t of templates) {
        const [existing] = await tx
          .select({ id: challenges.id })
          .from(challenges)
          .where(and(eq(challenges.gymId, gymId), eq(challenges.title, t.title)))
          .limit(1);
        if (existing) continue;
        await tx.insert(challenges).values({
          gymId,
          title: t.title,
          description: t.description,
          metric: t.metric,
          startsOn: t.startsOn,
          endsOn: t.endsOn,
          createdBy: null,
        });
      }
    });
  } catch {
    // best effort - the page still renders existing challenges
  }
}

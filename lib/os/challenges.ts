import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import { attendance, challenges, members, users, workoutSets, workoutSessions } from "@/lib/db/schema";
import { todayIST } from "./membership";

export type ChallengeRow = {
  id: string;
  title: string;
  description: string | null;
  metric: "visits" | "prs";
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
  input: { title: string; description?: string; metric: "visits" | "prs"; startsOn: string; endsOn: string }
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
  metric: "visits" | "prs",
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
      const counts = await metricCounts(tx, gymId, c.metric as "visits" | "prs", c.startsOn, c.endsOn);
      let leaderName: string | null = null;
      let leaderValue = 0;
      for (const [mid, v] of counts) {
        if (v > leaderValue) {
          leaderValue = v;
          const [m] = await tx
            .select({ name: users.name })
            .from(members)
            .innerJoin(users, eq(users.id, members.userId))
            .where(eq(members.id, mid))
            .limit(1);
          leaderName = m?.name ?? null;
        }
      }
      out.push({
        id: c.id,
        title: c.title,
        description: c.description,
        metric: c.metric as "visits" | "prs",
        startsOn: c.startsOn,
        endsOn: c.endsOn,
        status: statusOf(c.startsOn, c.endsOn),
        leaderName,
        leaderValue,
        participants: counts.size,
      });
    }
    return out;
  });
}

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
    const counts = await metricCounts(tx, gymId, c.metric as "visits" | "prs", c.startsOn, c.endsOn);
    if (counts.size === 0) return [];
    const ids = [...counts.keys()];
    const names = await tx
      .select({ id: members.id, name: users.name, code: members.memberCode })
      .from(members)
      .leftJoin(users, eq(users.id, members.userId))
      .where(
        and(
          eq(members.gymId, gymId),
          sql`${members.id} in (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})`
        )
      );
    const byId = new Map(names.map((n) => [n.id, n]));
    return ids
      .map((id) => ({
        memberId: id,
        name: byId.get(id)?.name ?? "Member",
        memberCode: byId.get(id)?.code ?? "",
        value: counts.get(id) ?? 0,
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, limit);
  });
}

export type MemberChallengeView = ChallengeRow & { myValue: number; myRank: number | null };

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
    out.push({
      ...c,
      myValue: mine?.value ?? 0,
      myRank: mine ? leaders.findIndex((l) => l.memberId === memberId) + 1 : null,
    });
  }
  return out;
}

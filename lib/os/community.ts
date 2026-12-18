import { and, desc, eq, gte, ilike, inArray, ne, or, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import {
  attendance,
  communityPosts,
  memberFriends,
  memberGoals,
  members,
  users,
  workoutSessions,
  workoutSets,
} from "@/lib/db/schema";

export class CommunityError extends Error {}

export type FriendRelation = "none" | "friends" | "incoming" | "outgoing";

export type CommunityProfile = {
  memberId: string;
  name: string;
  memberCode: string;
  optIn: boolean;
};

export type FriendCandidate = {
  memberId: string;
  name: string;
  memberCode: string;
  relation: FriendRelation;
};

export type FriendLists = {
  friends: { memberId: string; name: string; memberCode: string; since: string }[];
  incoming: { requestId: string; memberId: string; name: string; memberCode: string; createdAt: string }[];
  outgoing: { requestId: string; memberId: string; name: string; memberCode: string; createdAt: string }[];
};

export type CommunityPostView = {
  id: string;
  memberId: string;
  authorName: string;
  content: string;
  createdAt: string;
  mine: boolean;
};

export type FriendActivityRow = {
  memberId: string;
  name: string;
  memberCode: string;
  visits: number;
  prs: number;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Tx = any;

async function assertMemberInGym(tx: Tx, gymId: string, memberId: string): Promise<void> {
  const [m] = await tx
    .select({ id: members.id })
    .from(members)
    .where(and(eq(members.id, memberId), eq(members.gymId, gymId)))
    .limit(1);
  if (!m) throw new CommunityError("Member not found");
}

async function friendRelations(tx: Tx, memberId: string): Promise<Map<string, FriendRelation>> {
  const rows = await tx
    .select()
    .from(memberFriends)
    .where(or(eq(memberFriends.requesterId, memberId), eq(memberFriends.addresseeId, memberId)));
  const map = new Map<string, FriendRelation>();
  for (const r of rows as Array<typeof memberFriends.$inferSelect>) {
    const other = r.requesterId === memberId ? r.addresseeId : r.requesterId;
    if (r.status === "accepted") map.set(other, "friends");
    else if (r.status === "pending" && map.get(other) !== "friends") {
      map.set(other, r.requesterId === memberId ? "outgoing" : "incoming");
    }
  }
  return map;
}

async function acceptedFriendIds(tx: Tx, gymId: string, memberId: string): Promise<string[]> {
  const rows = (await tx
    .select({
      requesterId: memberFriends.requesterId,
      addresseeId: memberFriends.addresseeId,
    })
    .from(memberFriends)
    .where(
      and(
        eq(memberFriends.gymId, gymId),
        eq(memberFriends.status, "accepted"),
        or(eq(memberFriends.requesterId, memberId), eq(memberFriends.addresseeId, memberId))
      )
    )) as Array<{ requesterId: string; addresseeId: string }>;
  return rows.map((r) => (r.requesterId === memberId ? r.addresseeId : r.requesterId));
}

export async function getCommunityProfile(
  gymId: string,
  memberId: string
): Promise<CommunityProfile | null> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .select({
        memberId: members.id,
        name: users.name,
        memberCode: members.memberCode,
        optIn: memberGoals.communityOptIn,
      })
      .from(members)
      .leftJoin(users, eq(users.id, members.userId))
      .leftJoin(memberGoals, eq(memberGoals.memberId, members.id))
      .where(and(eq(members.id, memberId), eq(members.gymId, gymId)))
      .limit(1);
    if (!row) return null;
    return {
      memberId: row.memberId,
      name: row.name ?? "Member",
      memberCode: row.memberCode,
      optIn: Boolean(row.optIn),
    };
  });
}

/** Toggle leaderboard visibility for this member. */
export async function setCommunityOptIn(gymId: string, memberId: string, optIn: boolean): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await assertMemberInGym(tx, gymId, memberId);
    await tx
      .insert(memberGoals)
      .values({ memberId, goal: "maintain", communityOptIn: optIn })
      .onConflictDoUpdate({
        target: memberGoals.memberId,
        set: { communityOptIn: optIn, updatedAt: new Date() },
      });
  });
}

/** Find members of the same gym by name or member code, with relationship state. */
export async function searchMembersForFriends(
  gymId: string,
  memberId: string,
  query: string
): Promise<FriendCandidate[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const escaped = q.replace(/[\\%_]/g, "\\$&");
  const pattern = `%${escaped}%`;
  return withTenant(gymId, async (tx) => {
    const rows = (await tx
      .select({ memberId: members.id, name: users.name, memberCode: members.memberCode })
      .from(members)
      .leftJoin(users, eq(users.id, members.userId))
      .where(
        and(
          eq(members.gymId, gymId),
          ne(members.id, memberId),
          or(ilike(users.name, pattern), ilike(members.memberCode, pattern))
        )
      )
      .orderBy(members.memberCode)
      .limit(12)) as Array<{ memberId: string; name: string | null; memberCode: string }>;
    const relations = await friendRelations(tx, memberId);
    return rows.map((r) => ({
      memberId: r.memberId,
      name: r.name ?? "Member",
      memberCode: r.memberCode,
      relation: relations.get(r.memberId) ?? "none",
    }));
  });
}

/** Send a request; if the other member already asked us, accept it instead. */
export async function sendFriendRequest(
  gymId: string,
  memberId: string,
  targetMemberId: string
): Promise<{ status: "pending" | "accepted" }> {
  if (memberId === targetMemberId) throw new CommunityError("You cannot add yourself");
  return withTenant(gymId, async (tx) => {
    await assertMemberInGym(tx, gymId, memberId);
    const [target] = await tx
      .select({ id: members.id })
      .from(members)
      .where(and(eq(members.id, targetMemberId), eq(members.gymId, gymId)))
      .limit(1);
    if (!target) throw new CommunityError("Member not found in your gym");

    const existing = (await tx
      .select()
      .from(memberFriends)
      .where(
        and(
          eq(memberFriends.gymId, gymId),
          or(
            and(eq(memberFriends.requesterId, memberId), eq(memberFriends.addresseeId, targetMemberId)),
            and(eq(memberFriends.requesterId, targetMemberId), eq(memberFriends.addresseeId, memberId))
          )
        )
      )) as Array<typeof memberFriends.$inferSelect>;

    if (existing.some((r) => r.status === "accepted")) {
      throw new CommunityError("You are already friends");
    }

    const incoming = existing.find(
      (r) => r.status === "pending" && r.requesterId === targetMemberId && r.addresseeId === memberId
    );
    if (incoming) {
      await tx
        .update(memberFriends)
        .set({ status: "accepted", respondedAt: new Date() })
        .where(eq(memberFriends.id, incoming.id));
      // Remove any duplicate outgoing rows so future lookups stay clean.
      for (const r of existing) {
        if (r.id !== incoming.id) await tx.delete(memberFriends).where(eq(memberFriends.id, r.id));
      }
      return { status: "accepted" as const };
    }

    if (existing.some((r) => r.status === "pending" && r.requesterId === memberId)) {
      throw new CommunityError("Friend request already sent");
    }

    // Clear declined/old rows so the pair can try again.
    for (const r of existing) await tx.delete(memberFriends).where(eq(memberFriends.id, r.id));

    await tx.insert(memberFriends).values({
      gymId,
      requesterId: memberId,
      addresseeId: targetMemberId,
      status: "pending",
    });
    return { status: "pending" as const };
  });
}

export async function respondFriendRequest(
  gymId: string,
  memberId: string,
  requestId: string,
  accept: boolean
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const updated = await tx
      .update(memberFriends)
      .set({ status: accept ? "accepted" : "declined", respondedAt: new Date() })
      .where(
        and(
          eq(memberFriends.id, requestId),
          eq(memberFriends.gymId, gymId),
          eq(memberFriends.addresseeId, memberId),
          eq(memberFriends.status, "pending")
        )
      )
      .returning({ id: memberFriends.id });
    if (!updated.length) throw new CommunityError("Friend request not found");
  });
}

/** Remove an accepted friend, cancel an outgoing request or decline an incoming one. */
export async function removeFriend(gymId: string, memberId: string, friendMemberId: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const deleted = await tx
      .delete(memberFriends)
      .where(
        and(
          eq(memberFriends.gymId, gymId),
          or(
            and(eq(memberFriends.requesterId, memberId), eq(memberFriends.addresseeId, friendMemberId)),
            and(eq(memberFriends.requesterId, friendMemberId), eq(memberFriends.addresseeId, memberId))
          )
        )
      )
      .returning({ id: memberFriends.id });
    if (!deleted.length) throw new CommunityError("Request or friend not found");
  });
}

export async function listFriends(gymId: string, memberId: string): Promise<FriendLists> {
  return withTenant(gymId, async (tx) => {
    const rows = (await tx
      .select()
      .from(memberFriends)
      .where(
        and(
          eq(memberFriends.gymId, gymId),
          or(eq(memberFriends.requesterId, memberId), eq(memberFriends.addresseeId, memberId))
        )
      )
      .orderBy(desc(memberFriends.createdAt))) as Array<typeof memberFriends.$inferSelect>;

    const otherIds = Array.from(
      new Set(rows.map((r) => (r.requesterId === memberId ? r.addresseeId : r.requesterId)))
    );
    const names = new Map<string, { name: string; memberCode: string }>();
    if (otherIds.length > 0) {
      const people = (await tx
        .select({ id: members.id, name: users.name, memberCode: members.memberCode })
        .from(members)
        .leftJoin(users, eq(users.id, members.userId))
        .where(inArray(members.id, otherIds))) as Array<{ id: string; name: string | null; memberCode: string }>;
      for (const p of people) names.set(p.id, { name: p.name ?? "Member", memberCode: p.memberCode });
    }

    const lists: FriendLists = { friends: [], incoming: [], outgoing: [] };
    for (const r of rows) {
      const other = r.requesterId === memberId ? r.addresseeId : r.requesterId;
      const info = names.get(other) ?? { name: "Member", memberCode: "" };
      if (r.status === "accepted") {
        lists.friends.push({
          memberId: other,
          name: info.name,
          memberCode: info.memberCode,
          since: (r.respondedAt ?? r.createdAt).toISOString(),
        });
      } else if (r.status === "pending" && r.addresseeId === memberId) {
        lists.incoming.push({
          requestId: r.id,
          memberId: other,
          name: info.name,
          memberCode: info.memberCode,
          createdAt: r.createdAt.toISOString(),
        });
      } else if (r.status === "pending" && r.requesterId === memberId) {
        lists.outgoing.push({
          requestId: r.id,
          memberId: other,
          name: info.name,
          memberCode: info.memberCode,
          createdAt: r.createdAt.toISOString(),
        });
      }
    }
    return lists;
  });
}

export async function createCommunityPost(
  gymId: string,
  memberId: string,
  content: string
): Promise<{ id: string }> {
  const text = content.trim();
  if (text.length < 2) throw new CommunityError("Write a short update first");
  if (text.length > 500) throw new CommunityError("Keep your update under 500 characters");
  return withTenant(gymId, async (tx) => {
    await assertMemberInGym(tx, gymId, memberId);
    const [row] = await tx
      .insert(communityPosts)
      .values({ gymId, memberId, content: text })
      .returning({ id: communityPosts.id });
    return { id: row.id };
  });
}

export async function deleteCommunityPost(gymId: string, memberId: string, postId: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const deleted = await tx
      .delete(communityPosts)
      .where(
        and(
          eq(communityPosts.id, postId),
          eq(communityPosts.memberId, memberId),
          eq(communityPosts.gymId, gymId)
        )
      )
      .returning({ id: communityPosts.id });
    if (!deleted.length) throw new CommunityError("Post not found");
  });
}

/** Feed of updates from the member and their accepted friends. */
export async function listCommunityFeed(
  gymId: string,
  memberId: string,
  limit = 30
): Promise<CommunityPostView[]> {
  return withTenant(gymId, async (tx) => {
    const friendIds = await acceptedFriendIds(tx, gymId, memberId);
    const visible = [memberId, ...friendIds];
    const rows = (await tx
      .select({
        id: communityPosts.id,
        memberId: communityPosts.memberId,
        content: communityPosts.content,
        createdAt: communityPosts.createdAt,
        authorName: users.name,
      })
      .from(communityPosts)
      .leftJoin(members, eq(members.id, communityPosts.memberId))
      .leftJoin(users, eq(users.id, members.userId))
      .where(and(eq(communityPosts.gymId, gymId), inArray(communityPosts.memberId, visible)))
      .orderBy(desc(communityPosts.createdAt))
      .limit(Math.min(Math.max(limit, 1), 60))) as Array<{
      id: string;
      memberId: string;
      content: string;
      createdAt: Date;
      authorName: string | null;
    }>;
    return rows.map((r) => ({
      id: r.id,
      memberId: r.memberId,
      authorName: r.authorName ?? "Member",
      content: r.content,
      createdAt: r.createdAt.toISOString(),
      mine: r.memberId === memberId,
    }));
  });
}

/** This-week visits and PRs for accepted friends. */
export async function listFriendActivity(
  gymId: string,
  memberId: string,
  days = 7
): Promise<FriendActivityRow[]> {
  const since = new Date(Date.now() - days * 86400000);
  return withTenant(gymId, async (tx) => {
    const friendIds = await acceptedFriendIds(tx, gymId, memberId);
    if (friendIds.length === 0) return [];

    const visits = (await tx
      .select({ memberId: attendance.memberId, c: sql<number>`count(*)::int` })
      .from(attendance)
      .where(and(inArray(attendance.memberId, friendIds), gte(attendance.checkIn, since)))
      .groupBy(attendance.memberId)) as Array<{ memberId: string; c: number }>;

    const prs = (await tx
      .select({ memberId: workoutSessions.memberId, c: sql<number>`count(*)::int` })
      .from(workoutSets)
      .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSets.sessionId))
      .where(
        and(
          inArray(workoutSessions.memberId, friendIds),
          eq(workoutSets.isPr, true),
          gte(workoutSessions.createdAt, since)
        )
      )
      .groupBy(workoutSessions.memberId)) as Array<{ memberId: string; c: number }>;

    const people = (await tx
      .select({ id: members.id, name: users.name, memberCode: members.memberCode })
      .from(members)
      .leftJoin(users, eq(users.id, members.userId))
      .where(inArray(members.id, friendIds))) as Array<{
      id: string;
      name: string | null;
      memberCode: string;
    }>;

    const visitMap = new Map(visits.map((v) => [v.memberId, Number(v.c)]));
    const prMap = new Map(prs.map((p) => [p.memberId, Number(p.c)]));
    return people
      .map((p) => ({
        memberId: p.id,
        name: p.name ?? "Member",
        memberCode: p.memberCode,
        visits: visitMap.get(p.id) ?? 0,
        prs: prMap.get(p.id) ?? 0,
      }))
      .sort((a, b) => b.visits - a.visits || b.prs - a.prs || a.name.localeCompare(b.name));
  });
}

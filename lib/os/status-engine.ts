/**
 * FREAK OS · Auto member status engine (M4)
 *
 * Runs daily (cron). Derives member status from subscription end date
 * and updates members table. Manual states (blocked, frozen, cancelled)
 * always take priority over computed states.
 */

import { withTenant } from "@/lib/db/client";
import { members, subscriptions, users } from "@/lib/db/schema";
import { desc, eq } from "drizzle-orm";
import { deriveMemberStatus, todayIST, type MemberStatus } from "./membership";

export type StatusChange = {
  memberId: string;
  memberCode: string;
  name: string;
  oldStatus: string;
  newStatus: string;
  reason: string;
};

/**
 * Run status update for a gym. Returns list of changes made.
 */
export async function updateMemberStatuses(gymId: string): Promise<StatusChange[]> {
  return withTenant(gymId, async (tx) => {
    const today = todayIST();

    const rows = await tx
      .select({
        id: members.id,
        memberCode: members.memberCode,
        status: members.status,
        name: users.name,
      })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .limit(5000);

    const changes: StatusChange[] = [];

    for (const row of rows) {
      const oldStatus = row.status;

      // Get latest subscription end for this member
      const [sub] = await tx
        .select({ end: subscriptions.end, status: subscriptions.status })
        .from(subscriptions)
        .where(eq(subscriptions.memberId, row.id))
        .orderBy(desc(subscriptions.end))
        .limit(1);

      const newStatus = deriveMemberStatus({
        storedStatus: oldStatus as MemberStatus,
        subscriptionEnd: sub?.end ?? null,
        today,
      });

      if (newStatus !== oldStatus) {
        await tx
          .update(members)
          .set({ status: newStatus })
          .where(eq(members.id, row.id));

        changes.push({
          memberId: row.id,
          memberCode: row.memberCode,
          name: row.name,
          oldStatus,
          newStatus,
          reason: sub?.end ? `Plan ends ${sub.end}` : "No active subscription",
        });
      }
    }

    return changes;
  });
}

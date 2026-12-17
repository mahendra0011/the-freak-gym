import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import {
  invoices,
  members,
  messageLogs,
  messageTemplates,
  subscriptions,
  users,
} from "@/lib/db/schema";
import { daysBetween, todayIST } from "./membership";

/**
 * Reminder engine (C3): queues messages for expiry, dues, absent and
 * birthday triggers. Delivery happens once an SMS/WhatsApp provider is
 * configured — rows stay `queued` in message_logs until then.
 * Safe to re-run: same member+trigger is queued at most once per day.
 */

export type ReminderRun = {
  expiring: number;
  expired: number;
  dues: number;
  absent: number;
  birthdays: number;
  total: number;
};

export async function runReminders(gymId: string): Promise<ReminderRun> {
  const today = todayIST();

  return withTenant(gymId, async (tx) => {
    const counts: ReminderRun = { expiring: 0, expired: 0, dues: 0, absent: 0, birthdays: 0, total: 0 };

    const [template] = await tx
      .select({ id: messageTemplates.id, channel: messageTemplates.channel })
      .from(messageTemplates)
      .where(
        and(
          eq(messageTemplates.gymId, gymId),
          eq(messageTemplates.approvalStatus, "approved")
        )
      )
      .orderBy(asc(messageTemplates.createdAt))
      .limit(1);

    const channel = template?.channel ?? "whatsapp";
    const templateId = template?.id ?? null;

    const queue = async (memberIds: string[]) => {
      // Never queue for soft-deleted members of another (or this) gym.
      const uniqueIds = [...new Set(memberIds)];
      const alive =
        uniqueIds.length > 0
          ? await tx
              .select({ id: members.id })
              .from(members)
              .where(
                and(
                  inArray(members.id, uniqueIds),
                  eq(members.gymId, gymId),
                  isNull(members.deletedAt)
                )
              )
          : [];
      const aliveSet = new Set(alive.map((r) => r.id));
      const fresh: string[] = [];
      for (const memberId of uniqueIds.filter((id) => aliveSet.has(id))) {
        const [already] = await tx
          .select({ c: sql<number>`count(*)::int` })
          .from(messageLogs)
          .where(
            and(
              eq(messageLogs.memberId, memberId),
              sql`${messageLogs.createdAt}::date = current_date`
            )
          );
        if ((already?.c ?? 0) === 0) fresh.push(memberId);
      }
      if (fresh.length > 0) {
        await tx.insert(messageLogs).values(
          fresh.map((memberId) => ({
            gymId,
            memberId,
            channel,
            templateId,
            status: "queued",
          }))
        );
      }
      return fresh.length;
    };

    // 1) Expiring (0–7 days) + expired (past end)
    const subRows = await tx
      .select({
        memberId: subscriptions.memberId,
        end: sql<string>`to_char(${subscriptions.end}, 'YYYY-MM-DD')`,
      })
      .from(subscriptions)
      .where(eq(subscriptions.status, "active"));

    const expiringIds: string[] = [];
    const expiredIds: string[] = [];
    for (const r of subRows) {
      const left = daysBetween(today, r.end);
      if (left >= 0 && left <= 7) expiringIds.push(r.memberId);
      if (left < 0) expiredIds.push(r.memberId);
    }
    counts.expiring = await queue(expiringIds);
    counts.expired = await queue(expiredIds);

    // 2) Dues pending
    const dueMemberIds = await tx
      .selectDistinct({ memberId: invoices.memberId })
      .from(invoices)
      .where(sql`${invoices.status} in ('issued','partially_paid')`);
    counts.dues = await queue(dueMemberIds.map((r) => r.memberId));

    // 3) Birthdays today (users.dob month-day == today)
    const birthdayRows = await tx
      .select({ memberId: members.id })
      .from(members)
      .innerJoin(users, eq(users.id, members.userId))
      .where(
        sql`to_char(${users.dob}, 'MM-DD') = ${today.slice(5)}`
      );
    counts.birthdays = await queue(birthdayRows.map((r) => r.memberId));

    // 4) Absent 5+ days (outside tenant tx would nest — compute inline)
    const absentRows = await tx
      .select({
        memberId: members.id,
        lastCheckIn: sql<string | null>`(select to_char(max(a.check_in) at time zone 'Asia/Kolkata', 'YYYY-MM-DD') from attendance a where a.member_id = ${members.id})`,
      })
      .from(members)
      .where(eq(members.status, "active"));

    const absentIds = absentRows
      .filter((r) => {
        if (!r.lastCheckIn) return true;
        return daysBetween(r.lastCheckIn.slice(0, 10), today) >= 5;
      })
      .map((r) => r.memberId);
    counts.absent = await queue(absentIds);

    counts.total = counts.expiring + counts.expired + counts.dues + counts.absent + counts.birthdays;
    return counts;
  });
}

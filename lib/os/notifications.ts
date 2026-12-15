import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { chatThreads, members, notifications } from "@/lib/db/schema";

export type NotificationRow = {
  id: string;
  title: string;
  body: string | null;
  read: boolean;
  createdAt: string;
};

export async function listNotifications(userId: string, limit = 40): Promise<NotificationRow[]> {
  const db = getDb();
  if (!db) return [];
  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt))
    .limit(limit);
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    body: r.body,
    read: r.read,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function unreadNotificationCount(userId: string): Promise<number> {
  const db = getDb();
  if (!db) return 0;
  const [row] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), eq(notifications.read, false)));
  return row?.c ?? 0;
}

export async function markNotificationRead(userId: string, id: string): Promise<void> {
  const db = getDb();
  if (!db) return;
  await db
    .update(notifications)
    .set({ read: true })
    .where(and(eq(notifications.id, id), eq(notifications.userId, userId)));
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  const db = getDb();
  if (!db) return;
  await db.update(notifications).set({ read: true }).where(eq(notifications.userId, userId));
}

export async function createNotification(input: {
  gymId: string | null;
  userId: string;
  title: string;
  body?: string | null;
  url?: string;
}): Promise<void> {
  const db = getDb();
  if (!db) return;
  await db.insert(notifications).values({
    gymId: input.gymId,
    userId: input.userId,
    title: input.title.slice(0, 160),
    body: input.body ? input.body.slice(0, 500) : null,
  });
  // Best-effort Web Push to the member's devices (never blocks the caller).
  try {
    const { sendPushToUser } = await import("./push");
    await sendPushToUser(input.userId, {
      title: input.title.slice(0, 160),
      body: input.body ?? null,
      url: input.url ?? "/member/notifications",
    });
  } catch {
    // push is best-effort; in-app notification already saved
  }
}

/** Notify the member side of a chat thread that a gym reply arrived. */
export async function notifyMemberOfReply(
  gymId: string,
  threadId: string,
  preview: string
): Promise<void> {
  const db = getDb();
  if (!db) return;
  const [row] = await db
    .select({ userId: members.userId })
    .from(chatThreads)
    .innerJoin(members, eq(members.id, chatThreads.memberId))
    .where(
      and(
        eq(chatThreads.id, threadId),
        eq(chatThreads.gymId, gymId),
        isNull(members.deletedAt)
      )
    )
    .limit(1);
  if (!row?.userId) return;
  await createNotification({
    gymId,
    userId: row.userId,
    title: "New message from your gym",
    body: preview,
  });
}

/** Notify a member that their diet plan has been approved by the gym. */
export async function notifyDietPlanApproved(
  gymId: string,
  memberId: string
): Promise<void> {
  const db = getDb();
  if (!db) return;
  const [row] = await db
    .select({ userId: members.userId })
    .from(members)
    .where(
      and(
        eq(members.id, memberId),
        eq(members.gymId, gymId),
        isNull(members.deletedAt)
      )
    )
    .limit(1);
  if (!row?.userId) return;
  await createNotification({
    gymId,
    userId: row.userId,
    title: "Diet plan approved ✅",
    body: "Your new diet plan has been approved. Open the Diet tab to view it.",
  });
}

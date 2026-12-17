import { and, desc, eq, isNull, or, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { chatThreads, invoices, members, notifications, staff, users } from "@/lib/db/schema";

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

/** Notify every owner + manager user of a gym (in-app + best-effort push). */
export async function notifyGymTeam(
  gymId: string,
  input: { title: string; body?: string | null; url?: string }
): Promise<void> {
  const db = getDb();
  if (!db) return;
  const rows = await db
    .select({ id: users.id })
    .from(users)
    .leftJoin(staff, eq(staff.userId, users.id))
    .where(and(eq(users.gymId, gymId), eq(users.isActive, true), or(eq(users.role, "owner"), eq(staff.presetRole, "manager"))));
  const ids = [...new Set(rows.map((r) => r.id))];
  for (const userId of ids) {
    await createNotification({ gymId, userId, title: input.title, body: input.body ?? null, url: input.url ?? "/owner/notifications" });
  }
}

/** Notify the user account behind a staff row (leave decision, salary paid...). */
export async function notifyStaffUser(
  gymId: string,
  staffId: string,
  input: { title: string; body?: string | null; url?: string }
): Promise<void> {
  const db = getDb();
  if (!db) return;
  const [row] = await db
    .select({ userId: staff.userId })
    .from(staff)
    .where(and(eq(staff.id, staffId), eq(staff.gymId, gymId)))
    .limit(1);
  if (!row?.userId) return;
  await createNotification({ gymId, userId: row.userId, title: input.title, body: input.body ?? null, url: input.url ?? "/owner/notifications" });
}

/** Notify the user account behind a member row (invoice paid, plan approved...). */
export async function notifyMemberUser(
  gymId: string,
  memberId: string,
  input: { title: string; body?: string | null; url?: string }
): Promise<void> {
  const db = getDb();
  if (!db) return;
  const [row] = await db
    .select({ userId: members.userId, email: users.email })
    .from(members)
    .innerJoin(users, eq(users.id, members.userId))
    .where(and(eq(members.id, memberId), eq(members.gymId, gymId), isNull(members.deletedAt)))
    .limit(1);
  if (!row?.userId) return;
  await createNotification({ gymId, userId: row.userId, title: input.title, body: input.body ?? null, url: input.url ?? "/member/notifications" });
  // Email channel mirror (best-effort, only when a provider is configured).
  try {
    if (row.email) {
      const { emailConfigured, sendEmail } = await import("@/lib/auth/email");
      if (emailConfigured()) {
        const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);
        await sendEmail({
          to: row.email,
          subject: input.title,
          text: input.body ?? input.title,
          html: `<p>${esc(input.body ?? input.title)}</p><p style="color:#666;font-size:12px">THE FREAK GYM · member app</p>`,
        });
      }
    }
  } catch {
    /* email best-effort */
  }
}

/** Notify the member behind a membership invoice (payment received, refund...). */
export async function notifyInvoiceMember(
  gymId: string,
  invoiceId: string,
  input: { title: string; body?: string | null; url?: string }
): Promise<void> {
  const db = getDb();
  if (!db) return;
  const [row] = await db
    .select({ memberId: invoices.memberId })
    .from(invoices)
    .where(and(eq(invoices.id, invoiceId), eq(invoices.gymId, gymId)))
    .limit(1);
  if (!row?.memberId) return;
  await notifyMemberUser(gymId, row.memberId, input);
}

/** Notify the member side of a chat thread that a gym reply arrived. */export async function notifyMemberOfReply(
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

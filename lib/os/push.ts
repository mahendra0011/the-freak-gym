import * as webpush from "web-push";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { pushSubscriptions } from "@/lib/db/schema";
import { isSafePushEndpoint } from "./pushEndpoint";

export { isSafePushEndpoint };

export type PushPayload = { title: string; body?: string | null; url?: string };

let configured = false;

function ensureConfigured(): boolean {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const priv = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!pub || !priv) return false;
  if (!configured) {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT?.trim() || "mailto:owner@thefreakgym.in", pub, priv);
    configured = true;
  }
  return true;
}

export function pushConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() && process.env.VAPID_PRIVATE_KEY?.trim());
}

const MAX_SUBSCRIPTIONS_PER_USER = 10;

export async function savePushSubscription(
  userId: string,
  sub: { endpoint: string; keys: { p256dh: string; auth: string } },
  userAgent?: string
): Promise<void> {
  const db = getDb();
  if (!db || !isSafePushEndpoint(sub.endpoint)) return;

  // Never steal another user's endpoint registration.
  const [existing] = await db
    .select({ userId: pushSubscriptions.userId })
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.endpoint, sub.endpoint))
    .limit(1);
  if (existing && existing.userId !== userId) return;

  await db
    .insert(pushSubscriptions)
    .values({ userId, endpoint: sub.endpoint, keysJson: sub.keys, userAgent: userAgent?.slice(0, 300) ?? null })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: { keysJson: sub.keys, userAgent: userAgent?.slice(0, 300) ?? null },
    });

  // Cap devices per user (prune oldest) so sends stay bounded.
  const mine = await db
    .select({ id: pushSubscriptions.id })
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, userId))
    .orderBy(asc(pushSubscriptions.createdAt));
  if (mine.length > MAX_SUBSCRIPTIONS_PER_USER) {
    const stale = mine.slice(0, mine.length - MAX_SUBSCRIPTIONS_PER_USER);
    for (const row of stale) {
      await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, row.id)).catch(() => {});
    }
  }
}

export async function deletePushSubscription(userId: string, endpoint: string): Promise<void> {
  const db = getDb();
  if (!db) return;
  const { and } = await import("drizzle-orm");
  await db
    .delete(pushSubscriptions)
    .where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, endpoint)));
}

/** Send a Web Push to every device of a user. Dead endpoints (410) are cleaned up. */
export async function sendPushToUser(userId: string, payload: PushPayload): Promise<number> {
  if (!ensureConfigured()) return 0;
  const db = getDb();
  if (!db) return 0;
  const subs = await db
    .select()
    .from(pushSubscriptions)
    .where(eq(pushSubscriptions.userId, userId));
  if (subs.length === 0) return 0;

  const body = JSON.stringify(payload);
  let sent = 0;
  const deadline = Date.now() + 30_000;
  for (const sub of subs.slice(0, MAX_SUBSCRIPTIONS_PER_USER)) {
    if (Date.now() > deadline) break;
    if (!isSafePushEndpoint(sub.endpoint)) continue;
    const keys = sub.keysJson as { p256dh: string; auth: string };
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys }, body, { timeout: 15000 });
      sent++;
    } catch (error) {
      const status = (error as { statusCode?: number })?.statusCode;
      if (status === 410 || status === 404) {
        // Only delete if the row still matches the snapshot we tried to send to
        // (the endpoint may have been rebound to another user meanwhile).
        await db
          .delete(pushSubscriptions)
          .where(
            and(
              eq(pushSubscriptions.id, sub.id),
              eq(pushSubscriptions.userId, sub.userId),
              eq(pushSubscriptions.endpoint, sub.endpoint)
            )
          )
          .catch(() => {});
      } else {
        console.error("[push] send failed", status, (error as Error)?.message);
      }
    }
  }
  return sent;
}

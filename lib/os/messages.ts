import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import {
  creditTxns,
  creditWallet,
  gyms,
  members,
  messageLogs,
  messageTemplates,
  users,
} from "@/lib/db/schema";
import type { messageChannelEnum } from "@/lib/db/schema";
import { daysBetween, todayIST } from "./membership";
import type { LogRow, Segment, TemplateRow, WalletRow } from "./message-types";

export type Channel = (typeof messageChannelEnum.enumValues)[number];

export class MessageError extends Error {}

export type { LogRow, Segment, TemplateRow, WalletRow };
export { TRIGGERS, renderTemplate } from "./message-types";

export async function listTemplates(gymId: string): Promise<TemplateRow[]> {
  return withTenant(gymId, async (tx) => {
    return tx
      .select({
        id: messageTemplates.id,
        channel: messageTemplates.channel,
        name: messageTemplates.name,
        body: messageTemplates.body,
        approvalStatus: messageTemplates.approvalStatus,
      })
      .from(messageTemplates)
      .orderBy(asc(messageTemplates.createdAt));
  });
}

export async function createTemplate(
  gymId: string,
  input: { channel: Channel; name: string; body: string; approvalStatus: string }
): Promise<{ id: string }> {
  return withTenant(gymId, async (tx) => {
    const [row] = await tx
      .insert(messageTemplates)
      .values({
        gymId,
        channel: input.channel,
        name: input.name.trim(),
        body: input.body.trim(),
        approvalStatus: input.approvalStatus,
      })
      .returning({ id: messageTemplates.id });
    return { id: row.id };
  });
}

export async function updateTemplate(
  gymId: string,
  id: string,
  input: { channel: Channel; name: string; body: string; approvalStatus: string }
): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await tx
      .update(messageTemplates)
      .set({
        channel: input.channel,
        name: input.name.trim(),
        body: input.body.trim(),
        approvalStatus: input.approvalStatus,
      })
      .where(and(eq(messageTemplates.id, id), eq(messageTemplates.gymId, gymId)));
  });
}

export async function deleteTemplate(gymId: string, id: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    await tx
      .delete(messageTemplates)
      .where(and(eq(messageTemplates.id, id), eq(messageTemplates.gymId, gymId)));
  });
}

export async function listMessageLogs(gymId: string): Promise<LogRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: messageLogs.id,
        memberName: users.name,
        channel: messageLogs.channel,
        status: messageLogs.status,
        sentAt: messageLogs.sentAt,
        createdAt: messageLogs.createdAt,
      })
      .from(messageLogs)
      .leftJoin(members, eq(members.id, messageLogs.memberId))
      .leftJoin(users, eq(users.id, members.userId))
      .orderBy(desc(messageLogs.createdAt))
      .limit(30);

    return rows.map((r) => ({
      id: r.id,
      memberName: r.memberName,
      leadName: null,
      channel: r.channel,
      status: r.status,
      sentAt: r.sentAt ? r.sentAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    }));
  });
}

export async function getWallet(gymId: string): Promise<WalletRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({ channel: creditWallet.channel, balance: creditWallet.balance })
      .from(creditWallet)
      .where(eq(creditWallet.gymId, gymId));
    return rows.map((r) => ({ channel: r.channel, balance: Number(r.balance) }));
  });
}

export async function topUpCredits(
  gymId: string,
  channel: Channel,
  amount: number
): Promise<void> {
  if (!(amount > 0)) throw new MessageError("Amount must be greater than 0");

  await withTenant(gymId, async (tx) => {
    const [existing] = await tx
      .select()
      .from(creditWallet)
      .where(
        and(eq(creditWallet.gymId, gymId), eq(creditWallet.channel, channel))
      )
      .limit(1);

    if (existing) {
      await tx
        .update(creditWallet)
        .set({
          balance: (Number(existing.balance) + amount).toFixed(2),
          updatedAt: new Date(),
        })
        .where(eq(creditWallet.id, existing.id));
    } else {
      await tx.insert(creditWallet).values({
        gymId,
        channel,
        balance: amount.toFixed(2),
      });
    }

    await tx.insert(creditTxns).values({
      gymId,
      channel,
      amount: amount.toFixed(2),
      type: "topup",
      note: "Manual top-up",
    });
  });
}

/**
 * Queues a broadcast for a member segment.
 * Delivery is deferred until an SMS/WhatsApp provider is configured —
 * rows are stored as `queued` in message_logs.
 */
export async function queueBroadcast(
  gymId: string,
  input: { templateId: string; segment: Segment }
): Promise<{ queued: number; segment: Segment }> {
  return withTenant(gymId, async (tx) => {
    const [template] = await tx
      .select()
      .from(messageTemplates)
      .where(
        and(
          eq(messageTemplates.id, input.templateId),
          eq(messageTemplates.gymId, gymId)
        )
      )
      .limit(1);
    if (!template) throw new MessageError("Template not found");
    if (template.approvalStatus !== "approved") {
      throw new MessageError("Template is not approved yet");
    }

    const today = todayIST();
    const memberRows = await tx
      .select({
        id: members.id,
        status: members.status,
        end: sql<
          string | null
        >`(select max(to_char(s.end, 'YYYY-MM-DD')) from subscriptions s where s.member_id = ${members.id} and s.status = 'active')`,
        unpaid: sql<number>`exists (
          select 1 from invoices i
          where i.member_id = ${members.id} and i.status in ('issued','partially_paid')
        )::int`,
      })
      .from(members)
      .where(and(eq(members.gymId, gymId), isNull(members.deletedAt)));

    const selected = memberRows.filter((m) => {
      if (input.segment === "all_active") return m.status === "active";
      if (input.segment === "due") return m.unpaid > 0;
      if (!m.end) return input.segment === "expired" && m.status === "expired";
      const left = daysBetween(today, m.end);
      if (input.segment === "expiring") return left >= 0 && left <= 7;
      return left < 0; // expired
    });

    if (selected.length > 0) {
      await tx.insert(messageLogs).values(
        selected.map((m) => ({
          gymId,
          memberId: m.id,
          channel: template.channel,
          templateId: template.id,
          status: "queued",
        }))
      );
    }

    return { queued: selected.length, segment: input.segment };
  });
}

export async function gymNameFor(gymId: string): Promise<string> {
  return withTenant(gymId, async (tx) => {
    const [gym] = await tx
      .select({ name: gyms.name })
      .from(gyms)
      .where(eq(gyms.id, gymId))
      .limit(1);
    return gym?.name ?? "THE FREAK GYM";
  });
}

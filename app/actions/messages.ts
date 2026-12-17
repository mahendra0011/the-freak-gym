"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission, requireStaff } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import {
  createTemplate,
  deleteTemplate,
  MessageError,
  queueBroadcast,
  topUpCredits,
  updateTemplate,
  type Channel,
} from "@/lib/os/messages";

type Result = { ok: boolean; error?: string; queued?: number };

const CHANNELS = ["sms", "whatsapp", "email", "push", "in_app"] as const;

export async function createTemplateAction(input: {
  channel: string;
  name: string;
  body: string;
  approvalStatus?: string;
}): Promise<Result> {
  const user = await requirePermission("crm.manage");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet. Please try again later." };

  const parsed = z
    .object({
      channel: z.enum(CHANNELS),
      name: z.string().min(2, "Enter the template name"),
      body: z.string().min(5, "Enter the message body"),
      approvalStatus: z.enum(["draft", "approved"]).default("draft"),
    })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form and try again" };
  }

  try {
    await createTemplate(user.gymId, {
      channel: parsed.data.channel as Channel,
      name: parsed.data.name,
      body: parsed.data.body,
      // Only the owner may create a template already marked approved;
      // staff-created templates always start as draft.
      approvalStatus:
        user.role === "owner" ? parsed.data.approvalStatus : "draft",
    });
    revalidatePath("/owner/messages");
    return { ok: true };
  } catch {
    return { ok: false, error: "Template could not be saved. Please try again" };
  }
}

export async function updateTemplateAction(
  id: string,
  input: { channel: string; name: string; body: string; approvalStatus?: string }
): Promise<Result> {
  const user = await requirePermission("crm.manage");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet. Please try again later." };
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Invalid template id" };

  const parsed = z
    .object({
      channel: z.enum(CHANNELS),
      name: z.string().min(2, "Enter the template name"),
      body: z.string().min(5, "Enter the message body"),
      approvalStatus: z.enum(["draft", "approved"]).default("draft"),
    })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form and try again" };
  }

  try {
    await updateTemplate(user.gymId, id, {
      channel: parsed.data.channel as Channel,
      name: parsed.data.name,
      body: parsed.data.body,
      approvalStatus: user.role === "owner" ? parsed.data.approvalStatus : "draft",
    });
    revalidatePath("/owner/messages");
    return { ok: true };
  } catch {
    return { ok: false, error: "Template could not be updated. Please try again" };
  }
}

export async function deleteTemplateAction(id: string): Promise<Result> {
  const user = await requirePermission("crm.manage");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet. Please try again later." };
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Invalid template id" };

  try {
    await deleteTemplate(user.gymId, id);
    revalidatePath("/owner/messages");
    return { ok: true };
  } catch {
    return { ok: false, error: "Template could not be deleted. Please try again" };
  }
}

export async function broadcastAction(input: {
  templateId: string;
  segment: string;
}): Promise<Result> {
  const user = await requirePermission("crm.manage");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet. Please try again later." };

  const parsed = z
    .object({
      templateId: z.string().uuid("Please select a template"),
      segment: z.enum(["all_active", "expiring", "expired", "due"]),
    })
    .safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form and try again" };
  }

  try {
    const res = await queueBroadcast(user.gymId, {
      templateId: parsed.data.templateId,
      segment: parsed.data.segment,
    });
    revalidatePath("/owner/messages");
    return { ok: true, queued: res.queued };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof MessageError ? error.message : "Broadcast queue failed. Please try again",
    };
  }
}

export async function topUpAction(input: {
  channel: string;
  amount: number;
}): Promise<Result> {
  const user = await requireStaff();
  if (user.role !== "owner") return { ok: false, error: "Only the owner can top up credits" };
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet. Please try again later." };

  const parsed = z
    .object({
      channel: z.enum(CHANNELS),
      amount: z.coerce.number().positive("Amount must be greater than 0"),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid details" };

  try {
    await topUpCredits(user.gymId, parsed.data.channel as Channel, parsed.data.amount);
    revalidatePath("/owner/messages");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof MessageError ? error.message : "Top-up failed. Please try again",
    };
  }
}

export async function runRemindersAction(): Promise<{
  ok: boolean;
  error?: string;
  counts?: { expiring: number; expired: number; dues: number; absent: number; birthdays: number; total: number };
}> {
  const user = await requirePermission("crm.manage");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  try {
    const { runReminders } = await import("@/lib/os/reminders");
    const counts = await runReminders(user.gymId);
    revalidatePath("/owner/messages");
    return { ok: true, counts };
  } catch {
    return { ok: false, error: "Reminders could not be run. Please try again" };
  }
}

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { createLead, deleteLead, moveLeadStage, startTrial } from "@/lib/os/leads";
import {
  LEAD_STAGES,
  leadSchema,
  type LeadValues,
} from "@/lib/os/lead-schema";

type Result = { ok: boolean; error?: string };

export async function createLeadAction(input: LeadValues): Promise<Result> {
  const user = await requirePermission("crm.manage");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) {
    return { ok: false, error: "Database is not configured yet. Please try again later." };
  }

  const parsed = leadSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Please check the form and try again" };
  }

  try {
    await createLead(user.gymId, parsed.data);
    revalidatePath("/owner/leads");
    return { ok: true };
  } catch {
    return { ok: false, error: "Lead could not be saved. Please try again" };
  }
}

export async function moveLeadStageAction(
  leadId: string,
  stage: string
): Promise<Result> {
  const user = await requirePermission("crm.manage");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) {
    return { ok: false, error: "Database is not configured yet. Please try again later." };
  }

  const id = z.string().uuid().safeParse(leadId);
  if (!id.success) return { ok: false, error: "Invalid lead" };

  const parsed = z.enum(LEAD_STAGES).safeParse(stage);
  if (!parsed.success) return { ok: false, error: "Invalid stage" };

  try {
    await moveLeadStage(user.gymId, id.data, parsed.data);
    revalidatePath("/owner/leads");
    return { ok: true };
  } catch {
    return { ok: false, error: "Stage could not be updated. Please try again" };
  }
}

export async function startTrialAction(
  leadId: string
): Promise<{ ok: boolean; error?: string; memberId?: string }> {
  const user = await requirePermission("crm.manage");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) {
    return { ok: false, error: "Database is not configured yet. Please try again later." };
  }

  const id = z.string().uuid().safeParse(leadId);
  if (!id.success) return { ok: false, error: "Invalid lead" };

  try {
    const res = await startTrial(user.gymId, id.data);
    revalidatePath("/owner/leads");
    revalidatePath("/owner/members");
    return { ok: true, memberId: res.memberId };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Trial could not be started. Please try again",
    };
  }
}

export async function deleteLeadAction(leadId: string): Promise<Result> {
  const user = await requirePermission("crm.manage");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet. Please try again later." };
  if (!z.string().uuid().safeParse(leadId).success) return { ok: false, error: "Invalid lead" };
  try {
    await deleteLead(user.gymId, leadId);
    revalidatePath("/owner/leads");
    revalidatePath("/owner");
    return { ok: true };
  } catch {
    return { ok: false, error: "Lead could not be deleted. Please try again." };
  }
}

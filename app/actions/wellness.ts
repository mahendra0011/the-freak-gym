"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission, requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";

type Result = { ok: boolean; error?: string; count?: number };

async function memberContext() {
  const user = await requireUser();
  if (!user.gymId) return { error: "No gym is assigned to this account" } as const;
  if (!isDbConfigured()) return { error: "Database is not configured yet" } as const;
  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) return { error: "Member record not found. Please complete onboarding" } as const;
  return { user, gymId: user.gymId, memberId } as const;
}

function refresh() {
  for (const p of [
    "/member/dashboard",
    "/member/wellness",
    "/member/diet",
    "/member/workout",
    "/member/progress",
    "/member/wearables",
    "/member/challenges",
    "/member/community",
  ]) {
    revalidatePath(p);
  }
}

function fail(error: unknown, fallback: string): Result {
  const msg = error instanceof Error ? error.message : "";
  return { ok: false, error: msg && msg.length < 160 ? msg : fallback };
}

/* ---------------------------- Daily check-in ---------------------------- */

const checkinSchema = z.object({
  date: z.string().optional(),
  sleepHours: z.union([z.number(), z.null()]).optional(),
  sleepQuality: z.union([z.number(), z.null()]).optional(),
  stress: z.union([z.number(), z.null()]).optional(),
  mood: z.union([z.number(), z.null()]).optional(),
  cravings: z.union([z.number(), z.null()]).optional(),
  soreness: z.union([z.number(), z.null()]).optional(),
  hrvMs: z.union([z.number(), z.null()]).optional(),
  plankSec: z.union([z.number(), z.null()]).optional(),
  notes: z.string().max(500).optional(),
});

export async function saveWellnessCheckinAction(input: z.infer<typeof checkinSchema>): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const parsed = checkinSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid check-in values" };
  try {
    const { upsertWellnessLog } = await import("@/lib/os/wellness");
    await upsertWellnessLog(ctx.gymId, ctx.memberId, parsed.data);
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error, "Check-in could not be saved. Please try again");
  }
}

/* ------------------------------- Injuries ------------------------------- */

const injurySchema = z.object({
  area: z.string().min(2).max(40),
  description: z.string().max(300).optional(),
  painLevel: z.number().int().min(1).max(10),
  expectedWeeks: z.number().int().min(1).max(12).optional(),
});

export async function addInjuryAction(input: z.infer<typeof injurySchema>): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const parsed = injurySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose an area and pain level" };
  try {
    const { addInjury } = await import("@/lib/os/wellness");
    await addInjury(ctx.gymId, ctx.memberId, parsed.data);
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error, "Injury could not be saved. Please try again");
  }
}

export async function resolveInjuryAction(injuryId: string): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const parsed = z.string().uuid().safeParse(injuryId);
  if (!parsed.success) return { ok: false, error: "Invalid injury" };
  try {
    const { resolveInjury } = await import("@/lib/os/wellness");
    await resolveInjury(ctx.gymId, ctx.memberId, parsed.data);
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error, "Could not mark the injury as recovered");
  }
}

/* ----------------------------- Body scans ------------------------------- */

export async function deleteBodyScanAction(scanId: string): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const parsed = z.string().uuid().safeParse(scanId);
  if (!parsed.success) return { ok: false, error: "Invalid scan" };
  try {
    const { deleteBodyScan } = await import("@/lib/os/wellness");
    await deleteBodyScan(ctx.gymId, ctx.memberId, parsed.data);
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error, "Scan could not be removed");
  }
}

/* ---------------------------- Health reports ---------------------------- */

export async function deleteHealthReportAction(reportId: string): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const parsed = z.string().uuid().safeParse(reportId);
  if (!parsed.success) return { ok: false, error: "Invalid report" };
  try {
    const { deleteHealthReport } = await import("@/lib/os/wellness");
    await deleteHealthReport(ctx.gymId, ctx.memberId, parsed.data);
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error, "Report could not be removed");
  }
}

/* ----------------------------- Fasting mode ----------------------------- */

export async function setFastingModeAction(mode: string): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  if (!["none", "navratri", "ekadashi", "ramzan", "karva_chauth"].includes(mode)) {
    return { ok: false, error: "Invalid fasting plan" };
  }
  try {
    const { setFastingMode } = await import("@/lib/os/wellness");
    await setFastingMode(ctx.gymId, ctx.memberId, mode);
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error, "Fasting plan could not be saved");
  }
}

/* -------------------------- Thali confirmation -------------------------- */

const thaliItemSchema = z.object({
  name: z.string().trim().min(2).max(80),
  qty: z.number().min(0.25).max(10),
  kcal: z.number().min(0).max(3000),
  protein: z.number().min(0).max(300),
});

const thaliSchema = z.object({
  description: z.string().max(400).optional(),
  predicted: z.array(thaliItemSchema).max(12),
  corrected: z.array(thaliItemSchema).min(1).max(12),
  /** True when the member changed anything vs the AI estimate. */
  edited: z.boolean().optional(),
});

/**
 * Member confirmed (and possibly corrected) a thali photo estimate. Logs the
 * corrected items and stores the correction so future scans learn the
 * member's usual portions.
 */
export async function confirmThaliAction(input: z.infer<typeof thaliSchema>): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const parsed = thaliSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Check the items - each needs a name and valid values" };
  const norm = (i: { name: string; qty: number; kcal: number; protein: number }) => ({
    name: i.name.trim(),
    qty: Math.round(i.qty * 100) / 100,
    kcal: Math.round(i.kcal),
    protein: Math.round(i.protein * 10) / 10,
  });
  // Round both sides before diffing: the AI estimate is raw while the
  // corrected list is rounded, so a raw compare would report fake edits.
  const predicted = parsed.data.predicted.map(norm);
  const items = parsed.data.corrected.map(norm);
  try {
    const { logAiFoodItems } = await import("@/lib/os/coaching");
    const { saveThaliCorrection } = await import("@/lib/os/wellness");
    const count = await logAiFoodItems(ctx.gymId, ctx.memberId, items, "photo");
    const changed =
      parsed.data.edited ||
      JSON.stringify(predicted) !== JSON.stringify(items);
    if (changed) {
      try {
        await saveThaliCorrection(ctx.gymId, ctx.memberId, {
          description: parsed.data.description ?? null,
          predicted,
          corrected: items,
        });
      } catch {
        // Learning is best-effort - the meal is already logged, never fail it.
      }
    }
    refresh();
    return { ok: true, count };
  } catch (error) {
    return fail(error, "Thali could not be logged. Please try again");
  }
}

/* ------------------------- Wearable connections ------------------------- */

export async function connectWearableAction(provider: string, deviceName?: string): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  if (typeof provider !== "string" || !/^[a-z0-9_]{2,32}$/.test(provider)) {
    return { ok: false, error: "Invalid provider" };
  }
  try {
    const { connectWearable } = await import("@/lib/os/wellness");
    await connectWearable(ctx.gymId, ctx.memberId, provider, deviceName ?? null);
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error, "Provider could not be connected");
  }
}

export async function disconnectWearableAction(provider: string): Promise<Result> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  if (typeof provider !== "string" || !/^[a-z0-9_]{2,32}$/.test(provider)) {
    return { ok: false, error: "Invalid provider" };
  }
  try {
    const { disconnectWearable } = await import("@/lib/os/wellness");
    await disconnectWearable(ctx.gymId, ctx.memberId, provider);
    refresh();
    return { ok: true };
  } catch (error) {
    return fail(error, "Provider could not be disconnected");
  }
}

/* ------------------------- Owner review workflow ------------------------ */

/** Owner / coach marks a flagged health report as reviewed (or reopens it). */
export async function setHealthReportStatusAction(reportId: string, status: "new" | "reviewed"): Promise<Result> {
  const user = await requirePermission("training.assign");
  if (!user.gymId || !isDbConfigured()) return { ok: false, error: "Database is not configured yet" };
  const parsed = z.object({ id: z.string().uuid(), status: z.enum(["new", "reviewed"]) }).safeParse({ id: reportId, status });
  if (!parsed.success) return { ok: false, error: "Invalid report" };
  try {
    const { setHealthReportStatus } = await import("@/lib/os/wellness");
    await setHealthReportStatus(user.gymId, parsed.data.id, parsed.data.status);
    revalidatePath("/owner/diet");
    return { ok: true };
  } catch (error) {
    return fail(error, "Report status could not be updated");
  }
}

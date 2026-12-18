"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { deleteCardioSession, logCardioSession } from "@/lib/os/cardio";
import { todayIST } from "@/lib/os/membership";

export type CardioResult = {
  ok: boolean;
  error?: string;
  distanceKm?: number;
  durationSec?: number;
  calories?: number;
};

async function memberContext() {
  const user = await requireUser();
  if (!user.gymId) return { error: "No gym is assigned to this account" } as const;
  if (!isDbConfigured()) return { error: "Database is not configured yet" } as const;
  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) return { error: "Member record not found. Please complete onboarding" } as const;
  return { user, gymId: user.gymId, memberId } as const;
}

function refreshWorkoutViews() {
  for (const p of ["/member/workout", "/member/dashboard", "/member/history"]) {
    revalidatePath(p);
  }
}

const dateRe = /^\d{4}-\d{2}-\d{2}$/;

const cardioSchema = z.object({
  activity: z.enum(["run", "cycle", "walk"]),
  distanceKm: z.coerce.number().min(0).max(500).optional(),
  durationSec: z.coerce.number().int().min(10, "Duration must be at least 10 seconds").max(86400),
  date: z.string().regex(dateRe, "Invalid date").optional(),
  calories: z.coerce.number().min(0).max(10000).optional(),
  route: z
    .array(
      z.object({
        lat: z.number().min(-90).max(90),
        lng: z.number().min(-180).max(180),
        t: z.number().optional(),
      })
    )
    .max(4000)
    .optional(),
});

export async function logCardioAction(input: {
  activity: "run" | "cycle" | "walk";
  distanceKm?: number;
  durationSec: number;
  date?: string;
  calories?: number;
  route?: { lat: number; lng: number; t?: number }[];
}): Promise<CardioResult> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };

  const parsed = cardioSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid cardio session" };
  const data = parsed.data;

  // Manual sessions need a distance; GPS sessions derive it from the route.
  const hasRoute = Array.isArray(data.route) && data.route.length >= 2;
  if (!hasRoute && !(data.distanceKm && data.distanceKm > 0)) {
    return { ok: false, error: "Enter a distance above 0" };
  }
  if (data.date) {
    const today = todayIST();
    if (data.date > today) return { ok: false, error: "Date cannot be in the future" };
    const earliest = new Date(Date.now() - 366 * 86400000).toISOString().slice(0, 10);
    if (data.date < earliest) return { ok: false, error: "Date is too far in the past" };
  }

  try {
    const res = await logCardioSession(ctx.gymId, ctx.memberId, {
      activity: data.activity,
      distanceKm: data.distanceKm,
      durationSec: data.durationSec,
      date: data.date,
      calories: data.calories && data.calories > 0 ? data.calories : undefined,
      route: data.route,
    });
    refreshWorkoutViews();
    return { ok: true, distanceKm: res.distanceKm, durationSec: res.durationSec, calories: res.calories };
  } catch (error) {
    const msg = error instanceof Error ? error.message : "";
    const known = ["Distance must be above 0", "Distance looks too large", "Duration must be at least 10 seconds", "Duration cannot exceed 24 hours", "Member not found"];
    return { ok: false, error: known.includes(msg) ? msg : "Cardio session could not be saved. Please try again" };
  }
}

export async function deleteCardioAction(id: string): Promise<CardioResult> {
  const ctx = await memberContext();
  if ("error" in ctx) return { ok: false, error: ctx.error };
  const parsed = z.string().uuid("Invalid session").safeParse(id);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid session" };
  try {
    await deleteCardioSession(ctx.gymId, ctx.memberId, parsed.data);
    refreshWorkoutViews();
    return { ok: true };
  } catch {
    return { ok: false, error: "Cardio session could not be removed. Please try again" };
  }
}

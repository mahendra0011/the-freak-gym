"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { updateExerciseCues } from "@/lib/os/coaching";

type Result = { ok: boolean; error?: string };

export async function updateExerciseCuesAction(input: {
  exerciseId: string;
  instructions?: string;
  videoUrl?: string;
}): Promise<Result> {
  const user = await requirePermission("training.assign");
  // The exercise library is a shared global catalogue (no per-gym rows), so
  // only the gym owner may edit cues/video URLs shown to everyone.
  if (user.role !== "owner") {
    return { ok: false, error: "Only the owner can edit the shared exercise library" };
  }
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const parsed = z
    .object({
      exerciseId: z.string().uuid("Invalid exercise"),
      instructions: z.string().max(2000).optional(),
      videoUrl: z
        .string()
        .max(500)
        .refine((v) => !v || /^https?:\/\//i.test(v.trim()), "Video URL must start with http:// or https://")
        .optional(),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await updateExerciseCues(user.gymId, parsed.data.exerciseId, {
      instructions: parsed.data.instructions ?? null,
      videoUrl: parsed.data.videoUrl ?? null,
    });
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not save cue" };
  }

  revalidatePath("/owner/exercises");
  revalidatePath("/owner/form-checks");
  return { ok: true };
}

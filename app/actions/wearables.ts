"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { importHealthSample, type HealthSampleInput } from "@/lib/os/wearables";

const sampleSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  source: z.string().optional(),
  steps: z.coerce.number().nullable().optional(),
  activeKcal: z.coerce.number().nullable().optional(),
  restingHr: z.coerce.number().nullable().optional(),
  sleepHours: z.coerce.number().nullable().optional(),
  distanceKm: z.coerce.number().nullable().optional(),
});

export async function importHealthAction(
  input: HealthSampleInput
): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) return { ok: false, error: "Member record not found" };

  const parsed = sampleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid health sample" };

  try {
    await importHealthSample(user.gymId, memberId, parsed.data);
    revalidatePath("/member/wearables");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Import failed" };
  }
}

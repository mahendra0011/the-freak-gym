"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { createChallenge, deleteChallenge } from "@/lib/os/challenges";

type Result = { ok: boolean; error?: string };

async function guard() {
  const user = await requirePermission("crm.manage");
  if (!user.gymId) return { error: "No gym is assigned to this account" } as const;
  if (!isDbConfigured()) return { error: "Database is not configured yet" } as const;
  return { user, gymId: user.gymId } as const;
}

const createSchema = z.object({
  title: z.string().min(3, "Enter a challenge title").max(120),
  description: z.string().max(500).optional(),
  metric: z.enum(["visits", "prs"]),
  startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a start date"),
  endsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select an end date"),
});

export async function createChallengeAction(input: {
  title: string;
  description?: string;
  metric: "visits" | "prs";
  startsOn: string;
  endsOn: string;
}): Promise<Result> {
  const g = await guard();
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  if (parsed.data.endsOn < parsed.data.startsOn) {
    return { ok: false, error: "End date must be after start date" };
  }

  try {
    await createChallenge(g.gymId, g.user.id, parsed.data);
    revalidatePath("/owner/challenges");
    revalidatePath("/member/challenges");
    return { ok: true };
  } catch {
    return { ok: false, error: "Challenge could not be created. Please try again" };
  }
}

export async function deleteChallengeAction(challengeId: string): Promise<Result> {
  const g = await guard();
  if ("error" in g) return { ok: false, error: g.error };

  const parsed = z.string().uuid().safeParse(challengeId);
  if (!parsed.success) return { ok: false, error: "Invalid challenge" };

  try {
    await deleteChallenge(g.gymId, parsed.data);
    revalidatePath("/owner/challenges");
    revalidatePath("/member/challenges");
    return { ok: true };
  } catch {
    return { ok: false, error: "Challenge could not be deleted. Please try again" };
  }
}

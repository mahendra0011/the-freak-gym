"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { getDb, isDbConfigured } from "@/lib/db/client";
import { sessions, users } from "@/lib/db/schema";
import { destroySession } from "@/lib/auth/session";

type Result = { ok: boolean; error?: string };

const prefsSchema = z.object({
  weightUnit: z.enum(["kg", "lb"]),
  language: z.enum(["en", "hi", "pa", "mr", "gu", "ta", "te", "bn"]),
});

/** Save member preferences (units + language) on the user row. */
export async function updatePreferencesAction(input: {
  weightUnit: string;
  language: string;
}): Promise<Result> {
  const user = await requireUser();
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };
  const parsed = prefsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid preferences" };

  const db = getDb();
  if (!db) return { ok: false, error: "Database is not configured yet" };

  try {
    await db
      .update(users)
      .set({
        unitsJson: { weight: parsed.data.weightUnit, height: "cm" },
        language: parsed.data.language,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));
    revalidatePath("/member/profile");
    revalidatePath("/member/progress");
    return { ok: true };
  } catch {
    return { ok: false, error: "Preferences could not be saved. Try again." };
  }
}

/**
 * Self-service account deletion (DPDP): deactivates the login, revokes all
 * sessions and signs the user out. Gym records (invoices, attendance) are
 * retained for statutory audit; the user cannot log in again.
 */
export async function requestAccountDeletionAction(): Promise<{ ok: boolean; error?: string }> {
  const user = await requireUser();
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };
  const db = getDb();
  if (!db) return { ok: false, error: "Database is not configured yet" };

  try {
    await db
      .update(users)
      .set({ isActive: false, updatedAt: new Date() })
      .where(eq(users.id, user.id));
    await db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(eq(sessions.userId, user.id));
    await destroySession();
  } catch {
    return { ok: false, error: "Account could not be deleted. Please contact the gym." };
  }
  redirect("/auth?deleted=1");
}

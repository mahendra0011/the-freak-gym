"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  createSession,
  requireUser,
  revokeAllSessions,
} from "@/lib/auth/session";
import { getDb, isDbConfigured } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { normalizePhone } from "@/lib/auth/phone";

type Result = { ok: boolean; error?: string };

const schema = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(80),
  phone: z
    .string()
    .trim()
    .refine((v) => v === "" || /^\d{10}$/.test(v.replace(/\D/g, "").slice(-10)), "Enter a valid 10-digit phone"),
  email: z
    .string()
    .trim()
    .refine((v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid email"),
});

/** Member edits their own name / phone / email (uniqueness enforced). */
export async function updateOwnProfileAction(input: {
  name: string;
  phone: string;
  email: string;
}): Promise<Result> {
  const user = await requireUser();
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };
  const { name, phone, email } = parsed.data;

  const db = getDb();
  if (!db) return { ok: false, error: "Database is not configured yet" };

  const nextEmail = email ? email.toLowerCase() : null;
  const nextPhone = phone ? normalizePhone(phone) : null;

  if (nextEmail) {
    const [dup] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, nextEmail))
      .limit(1);
    if (dup && dup.id !== user.id) return { ok: false, error: "That contact is already in use" };
  }
  if (nextPhone) {
    const [byPhone] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.phone, nextPhone))
      .limit(1);
    if (byPhone && byPhone.id !== user.id) return { ok: false, error: "That contact is already in use" };
  }

  const identifiersChanged =
    (user.email ?? null) !== nextEmail || (user.phone ?? null) !== nextPhone;

  await db
    .update(users)
    .set({ name, phone: nextPhone, email: nextEmail })
    .where(eq(users.id, user.id));

  // Changing login identifiers kills every other session; this browser gets
  // a fresh one so the legitimate user stays signed in.
  if (identifiersChanged) {
    await revokeAllSessions(user.id);
    await createSession(user.id);
  }

  revalidatePath("/member/profile");
  revalidatePath("/owner/members");
  return { ok: true };
}

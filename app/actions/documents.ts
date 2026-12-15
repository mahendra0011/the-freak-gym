"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { setDocumentVerified, MemberError } from "@/lib/os/members";

type Result = { ok: boolean; error?: string };

export async function setDocumentVerifiedAction(documentId: string, verified: boolean): Promise<Result> {
  const user = await requirePermission("members.edit");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const parsed = z
    .object({ documentId: z.string().uuid("Invalid document"), verified: z.boolean() })
    .safeParse({ documentId, verified });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  try {
    await setDocumentVerified(user.gymId, parsed.data.documentId, parsed.data.verified);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof MemberError ? e.message : e instanceof Error ? e.message : "Could not update document",
    };
  }

  revalidatePath("/owner/members");
  return { ok: true };
}

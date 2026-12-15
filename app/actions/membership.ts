"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberPayableInvoice } from "@/lib/os/billing";
import { getMemberIdByUserId, renewSubscription, MemberError } from "@/lib/os/members";

type Result = { ok: boolean; error?: string };

/**
 * Member self-renewal: creates the renewal subscription + issued invoice
 * (same path reception uses). The invoice becomes payable online/at the
 * counter right after — payment is never taken before the invoice exists.
 */
export async function memberRenewAction(planId: string): Promise<Result> {
  const user = await requireUser();
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const parsed = z.object({ planId: z.string().uuid("Please choose a plan") }).safeParse({ planId });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message };

  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) return { ok: false, error: "No member profile is linked to this account" };

  const existing = await getMemberPayableInvoice(user.gymId, memberId).catch(() => null);
  if (existing) {
    return { ok: false, error: "You already have a pending invoice — please pay it first (below)." };
  }

  try {
    await renewSubscription(user.gymId, memberId, parsed.data.planId, "continue");
  } catch (e) {
    return {
      ok: false,
      error: e instanceof MemberError ? e.message : e instanceof Error ? e.message : "Renewal failed. Please try again",
    };
  }

  revalidatePath("/member/membership");
  revalidatePath("/member/dashboard");
  revalidatePath("/owner/billing");
  return { ok: true };
}

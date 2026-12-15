"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { hashPassword } from "@/lib/auth/password";
import { getGymSettings } from "@/lib/os/settings";
import { setMemberCard, setMemberPinHash, MemberError } from "@/lib/os/members";

type Result = { ok: boolean; error?: string };

/** Assign or clear (empty string) a member's RFID card number. */
export async function setMemberCardAction(memberId: string, cardNumber: string): Promise<Result> {
  const user = await requirePermission("members.edit");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const parsed = z.object({ memberId: z.string().uuid(), cardNumber: z.string().max(64) }).safeParse({ memberId, cardNumber });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };

  const next = parsed.data.cardNumber.trim() || null;

  try {
    if (next) {
      const settings = await getGymSettings(user.gymId);
      const locked = settings?.attendanceConfig.card.allowCardReplace === false;
      if (locked) {
        const { getMember } = await import("@/lib/os/members");
        const member = await getMember(user.gymId, parsed.data.memberId);
        if (member?.cardNumber && member.cardNumber !== next) {
          return {
            ok: false,
            error: "Card replacement is disabled in Settings. Remove the current card first.",
          };
        }
      }
    }
    await setMemberCard(user.gymId, parsed.data.memberId, next);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : (e instanceof MemberError ? e.message : "Could not save card") };
  }

  revalidatePath(`/owner/members/${parsed.data.memberId}`);
  return { ok: true };
}

/**
 * Set or clear (empty pin) a member's check-in PIN.
 * PIN must be digits only, length from Settings (pin.pinLength, 4-6).
 * Setting a PIN also clears any lockout.
 */
export async function setMemberPinAction(memberId: string, pin: string): Promise<Result> {
  const user = await requirePermission("members.edit");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const parsed = z.object({ memberId: z.string().uuid(), pin: z.string().max(12) }).safeParse({ memberId, pin });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input" };

  const value = parsed.data.pin.trim();

  try {
    if (!value) {
      await setMemberPinHash(user.gymId, parsed.data.memberId, null);
    } else {
      const settings = await getGymSettings(user.gymId);
      const len = settings?.attendanceConfig.pin.pinLength ?? 4;
      if (!/^\d+$/.test(value) || value.length !== len) {
        return { ok: false, error: `PIN must be exactly ${len} digits (set in Settings > Attendance methods)` };
      }
      const hash = await hashPassword(value);
      await setMemberPinHash(user.gymId, parsed.data.memberId, hash);
    }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not save PIN" };
  }

  revalidatePath(`/owner/members/${parsed.data.memberId}`);
  return { ok: true };
}

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { verifyQrToken } from "@/lib/os/qr";
import {
  checkInMember,
  AttendanceError,
  findMemberIdByCard,
  getGateMemberInfo,
  verifyMemberPin,
  type GateMemberInfo,
} from "@/lib/os/attendance";

export type GateResult =
  | {
      ok: true;
      member: GateMemberInfo;
      decision: "allow" | "warn" | "deny";
      reason: string;
      method: "qr" | "manual" | "card" | "pin";
    }
  | { ok: false; error: string };

function decide(member: GateMemberInfo, autoBlock = false): { decision: "allow" | "warn" | "deny"; reason: string } {
  if (member.status === "trial" && member.source === "self-signup") {
    return { decision: "deny", reason: "Membership awaiting owner approval — entry not allowed yet" };
  }
  if (member.status === "blocked") return { decision: "deny", reason: "Member is blocked — entry not allowed" };
  if (member.status === "cancelled") return { decision: "deny", reason: "Membership is cancelled" };
  if (member.status === "expired") return { decision: "deny", reason: "Plan expired — please renew first" };
  if (member.status === "frozen") return { decision: "warn", reason: "Membership is frozen" };
  if (member.duesPending > 0 && autoBlock) {
    return { decision: "deny", reason: `₹${Math.round(member.duesPending).toLocaleString("en-IN")} dues pending — auto-block is on, pay first` };
  }
  if (member.duesPending > 0) return { decision: "warn", reason: `₹${Math.round(member.duesPending).toLocaleString("en-IN")} dues pending` };
  return { decision: "allow", reason: "Active member — welcome!" };
}

async function gymSettingsFor(gymId: string) {
  try {
    const { getGymSettings } = await import("@/lib/os/settings");
    return await getGymSettings(gymId);
  } catch {
    return null;
  }
}

/** Verifies a scanned dynamic QR token and returns the gate decision. */
export async function verifyGateQrAction(token: string): Promise<GateResult> {
  const user = await requirePermission("attendance.manage");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const settings = await gymSettingsFor(user.gymId);
  if (settings && !settings.attendance.qr) {
    return { ok: false, error: "QR check-in is turned off in Settings. Use manual check-in." };
  }

  const payload = verifyQrToken(token.trim(), settings?.attendanceConfig.qr.expirySeconds ?? 30);
  if (!payload) return { ok: false, error: "Invalid or expired QR. Please scan a fresh QR (30s)." };
  if (payload.gymId !== user.gymId) return { ok: false, error: "This QR belongs to another gym" };

  try {
    const member = await getGateMemberInfo(user.gymId, payload.memberId);
    if (!member) return { ok: false, error: "Member not found" };
    const { decision, reason } = decide(member, settings?.autoBlockExpired === true);
    return { ok: true, member, decision, reason, method: "qr" as const };
  } catch {
    return { ok: false, error: "Could not verify QR. Please try again" };
  }
}

/** Looks up a member by id (manual gate search) and returns the decision. */
export async function gateLookupAction(memberId: string): Promise<GateResult> {
  const user = await requirePermission("attendance.manage");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const parsed = z.string().uuid().safeParse(memberId);
  if (!parsed.success) return { ok: false, error: "Invalid member" };

  const settings = await gymSettingsFor(user.gymId);
  if (settings && !settings.attendance.manual) {
    return { ok: false, error: "Manual check-in is turned off in Settings. Scan the member QR." };
  }

  try {
    const member = await getGateMemberInfo(user.gymId, parsed.data);
    if (!member) return { ok: false, error: "Member not found" };
    const { decision, reason } = decide(member, settings?.autoBlockExpired === true);
    return { ok: true, member, decision, reason, method: "manual" as const };
  } catch {
    return { ok: false, error: "Lookup failed. Please try again" };
  }
}

async function decideForMember(userGymId: string, memberId: string, method: "card" | "pin"): Promise<GateResult> {
  const settings = await gymSettingsFor(userGymId);
  try {
    const member = await getGateMemberInfo(userGymId, memberId);
    if (!member) return { ok: false, error: "Member not found" };
    const { decision, reason } = decide(member, settings?.autoBlockExpired === true);
    return { ok: true, member, decision, reason, method };
  } catch {
    return { ok: false, error: "Could not verify. Please try again" };
  }
}

/** Verifies an RFID/NFC card tap (USB keyboard-wedge reader types the number). */
export async function gateCardAction(cardNumber: string): Promise<GateResult> {
  const user = await requirePermission("attendance.manage");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const card = cardNumber.trim();
  if (!card) return { ok: false, error: "Tap the card first" };

  const settings = await gymSettingsFor(user.gymId);
  if (settings && !settings.attendance.card) {
    return { ok: false, error: "Card check-in is turned off in Settings" };
  }

  try {
    const memberId = await findMemberIdByCard(user.gymId, card);
    if (!memberId) return { ok: false, error: "Card not registered to any member" };
    return decideForMember(user.gymId, memberId, "card");
  } catch {
    return { ok: false, error: "Could not read card. Please try again" };
  }
}

/** Verifies membership ID + PIN (with attempt lockout). */
export async function gatePinAction(memberCode: string, pin: string): Promise<GateResult> {
  const user = await requirePermission("attendance.manage");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const settings = await gymSettingsFor(user.gymId);
  if (settings && !settings.attendance.pin) {
    return { ok: false, error: "PIN check-in is turned off in Settings" };
  }

  try {
    const res = await verifyMemberPin(user.gymId, memberCode, pin, {
      maxAttempts: settings?.attendanceConfig.pin.maxAttempts ?? 5,
    });
    if (!res.ok) return { ok: false, error: res.error };
    return decideForMember(user.gymId, res.memberId, "pin");
  } catch {
    return { ok: false, error: "Could not verify PIN. Please try again" };
  }
}

/** Allows entry (manual override for warn/deny) and records check-in. */
export async function gateAllowAction(
  memberId: string,
  method: "qr" | "manual" | "card" | "pin" = "manual"
): Promise<{ ok: boolean; error?: string }> {
  const user = await requirePermission("attendance.manage");
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const parsed = z.string().uuid().safeParse(memberId);
  if (!parsed.success) return { ok: false, error: "Invalid member" };
  const parsedMethod = z.enum(["qr", "manual", "card", "pin"]).safeParse(method);
  if (!parsedMethod.success) return { ok: false, error: "Invalid method" };

  const settings = await gymSettingsFor(user.gymId);
  if (settings) {
    if (parsedMethod.data === "qr" && !settings.attendance.qr) {
      return { ok: false, error: "QR check-in is turned off in Settings" };
    }
    if (parsedMethod.data === "manual" && !settings.attendance.manual) {
      return { ok: false, error: "Manual check-in is turned off in Settings" };
    }
    if (parsedMethod.data === "card" && !settings.attendance.card) {
      return { ok: false, error: "Card check-in is turned off in Settings" };
    }
    if (parsedMethod.data === "pin" && !settings.attendance.pin) {
      return { ok: false, error: "PIN check-in is turned off in Settings" };
    }
  }

  try {
    await checkInMember(user.gymId, parsed.data, user.id, parsedMethod.data);
    revalidatePath("/owner/attendance");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof AttendanceError ? error.message : "Check-in failed. Please try again",
    };
  }
}

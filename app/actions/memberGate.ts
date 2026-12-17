"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getGymSettings } from "@/lib/os/settings";
import { verifyGateQrToken } from "@/lib/os/gatePin";
import { evaluateGeoFence } from "@/lib/os/geo";
import { checkInMember, getGateMemberInfo, AttendanceError } from "@/lib/os/attendance";
import { getMemberIdByUserId } from "@/lib/os/members";
import { todayIST } from "@/lib/os/membership";

type Result = { ok: boolean; error?: string };

const inputSchema = z.object({
  token: z.string().min(10).max(512),
  pin: z.string().min(6).max(6),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

/**
 * Member self check-in by scanning the gate QR:
 * 1) QR token (rotates every minute, signed) must verify for THIS gym.
 * 2) The PIN the member typed must match the PIN inside the scanned QR
 *    (which equals today's derived daily PIN).
 * 3) The device location must be inside the gym geo-fence — a forwarded
 *    screenshot therefore cannot check anyone in from home.
 */
export async function memberGateCheckInAction(input: {
  token: string;
  pin: string;
  lat: number;
  lng: number;
}): Promise<Result> {
  const user = await requireUser();
  if (!user.gymId) return { ok: false, error: "No gym is assigned to this account" };
  if (!isDbConfigured()) return { ok: false, error: "Database is not configured yet" };

  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Invalid scan. Please scan the gate QR again." };
  const { token, pin, lat, lng } = parsed.data;

  const settings = await getGymSettings(user.gymId).catch(() => null);
  if (!settings) return { ok: false, error: "Could not load gym settings. Please try again." };
  if (!settings.attendance.gateQr) {
    return { ok: false, error: "Gate QR check-in is turned off. Please check in at reception." };
  }

  const verified = verifyGateQrToken(token);
  if (!verified) {
    return { ok: false, error: "Invalid or expired gate QR. Scan a fresh QR at the gate (it changes every minute)." };
  }
  if (verified.gymId !== user.gymId) {
    return { ok: false, error: "This QR belongs to another gym" };
  }
  if (pin.trim() !== verified.pin) {
    return { ok: false, error: "Wrong PIN. Enter the PIN shown below the gate QR." };
  }

  const fence = evaluateGeoFence({ lat, lng }, settings);
  if (!fence.configured) {
    return { ok: false, error: "Gym location is not set yet. Please check in at reception." };
  }
  if (!fence.inside) {
    const dist =
      fence.distanceM >= 1000
        ? `${(fence.distanceM / 1000).toFixed(1)} km`
        : `${fence.distanceM} m`;
    return {
      ok: false,
      error: `You are about ${dist} from the gym. Gate QR check-in works only at the gym premises.`,
    };
  }

  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) return { ok: false, error: "No member profile is linked to this account." };

  // Staff gate ke same entry rules - self check-in se auto-block/expiry bypass na ho.
  const info = await getGateMemberInfo(user.gymId, memberId);
  if (!info) return { ok: false, error: "Member profile not found." };
  if (info.status === "trial" && info.source === "self-signup") {
    return { ok: false, error: "Membership awaiting owner approval - entry not allowed yet." };
  }
  if (info.status === "blocked") return { ok: false, error: "Member is blocked - entry not allowed." };
  if (info.status === "cancelled") return { ok: false, error: "Membership is cancelled." };
  if (info.status === "expired" || (info.planEnd && info.planEnd < todayIST())) {
    return { ok: false, error: "Plan expired - please renew first." };
  }
  if (info.duesPending > 0 && settings.autoBlockExpired === true) {
    return { ok: false, error: "Dues pending - auto-block is on, please pay at reception." };
  }

  try {
    await checkInMember(user.gymId, memberId, null, "gateqr");
  } catch (e) {
    return {
      ok: false,
      error: e instanceof AttendanceError ? e.message : "Check-in failed. Please try again",
    };
  }

  revalidatePath("/member/dashboard");
  revalidatePath("/member/attendance");
  revalidatePath("/owner/attendance");
  return { ok: true };
}

import { NextResponse } from "next/server";
import { apiError, requireApi } from "@/lib/auth/guard";
import { getGateQrPayload } from "@/lib/os/gatePin";
import { getGymSettings } from "@/lib/os/settings";

/**
 * Staff-only: fresh gate QR payload (daily PIN + rotating signed token) for
 * the gate screen display. The gate screen polls this every 30 seconds.
 * Returns only what staff may see on the gate display — never key material.
 */
export async function GET() {
  const auth = await requireApi();
  if ("response" in auth) return auth.response;

  const { user, perms } = auth;
  if (!perms.includes("attendance.manage")) {
    return apiError(403, "FORBIDDEN", "Attendance staff only");
  }
  if (!user.gymId) return apiError(400, "NO_GYM", "No gym is assigned to this account");

  const settings = await getGymSettings(user.gymId).catch(() => null);
  if (settings && !settings.attendance.gateQr) {
    return apiError(403, "GATE_QR_OFF", "Gate QR check-in is turned off in Settings");
  }

  const payload = await getGateQrPayload(user.gymId);
  return NextResponse.json({ data: payload });
}

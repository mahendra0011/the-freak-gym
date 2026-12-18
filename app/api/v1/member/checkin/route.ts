import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { haversineMeters } from "@/lib/os/geo";
import { getGymSettings } from "@/lib/os/settings";
import { getMemberIdByUserId } from "@/lib/os/members";
import { AttendanceError, checkInMember, getGateMemberInfo } from "@/lib/os/attendance";

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ message: "Login required" }, { status: 401 });
  if (!user.gymId || !isDbConfigured()) {
    return NextResponse.json({ message: "Database not configured" }, { status: 503 });
  }

  const body = (await req.json().catch(() => ({}))) as { lat?: number; lng?: number };
  const settings = await getGymSettings(user.gymId);
  if (settings?.attendance.geoFence) {
    if (typeof body.lat !== "number" || typeof body.lng !== "number") {
      return NextResponse.json(
        { message: "Location permission required to check in." },
        { status: 400 }
      );
    }
    if (settings.geoLat != null && settings.geoLng != null) {
      const dist = haversineMeters(
        { lat: settings.geoLat, lng: settings.geoLng },
        { lat: body.lat, lng: body.lng }
      );
      if (dist > settings.geoRadiusM) {
        return NextResponse.json(
          { message: `You are ${Math.round(dist)}m away (must be within ${settings.geoRadiusM}m of gym).` },
          { status: 403 }
        );
      }
    }
  }

  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) {
    return NextResponse.json({ message: "Member profile not found" }, { status: 404 });
  }

  // Dues auto-block: same rule as gate QR check-in.
  if (settings?.autoBlockExpired) {
    const info = await getGateMemberInfo(user.gymId, memberId);
    if (info && info.duesPending > 0) {
      return NextResponse.json(
        { message: "Dues pending - please pay at reception." },
        { status: 403 }
      );
    }
  }

  try {
    // Same entry rules as staff/gate check-in: plan expiry, trial approval,
    // blocked/cancelled and the duplicate open-session guard. A raw insert
    // here used to bypass all of them and mint repeat visits.
    await checkInMember(user.gymId, memberId, null, "geo");
  } catch (e) {
    return NextResponse.json(
      { message: e instanceof AttendanceError ? e.message : "Check-in failed. Please try again" },
      { status: 403 }
    );
  }

  return NextResponse.json({ ok: true, message: "Checked in ✓" });
}

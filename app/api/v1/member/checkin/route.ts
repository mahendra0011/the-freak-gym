import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured, withTenant } from "@/lib/db/client";
import { attendance, members } from "@/lib/db/schema";
import { haversineMeters } from "@/lib/os/geo";
import { getGymSettings } from "@/lib/os/settings";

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

  const memberId = await withTenant(user.gymId, async (tx) => {
    const [m] = await tx
      .select({ id: members.id, status: members.status })
      .from(members)
      .where(and(eq(members.gymId, user.gymId!), eq(members.userId, user.id)))
      .limit(1);
    return m ?? null;
  });

  if (!memberId) {
    return NextResponse.json({ message: "Member profile not found" }, { status: 404 });
  }
  if (memberId.status === "blocked" || memberId.status === "cancelled") {
    return NextResponse.json({ message: "Membership is not active" }, { status: 403 });
  }

  await withTenant(user.gymId, async (tx) => {
    await tx.insert(attendance).values({
      memberId: memberId.id,
    });
  });

  return NextResponse.json({ ok: true, message: "Checked in ✓" });
}

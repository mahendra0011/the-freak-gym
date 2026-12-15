import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { isDbConfigured } from "@/lib/db/client";
import {
  AttendanceError,
  checkInMember,
  checkoutByMember,
  findMemberIdByCodeOrPhone,
  getGateMemberInfo,
} from "@/lib/os/attendance";
import { todayIST } from "@/lib/os/membership";
import { gymCodeOf } from "@/lib/os/settings";

export const runtime = "nodejs";

/**
 * Biometric device push (ZKTeco / eSSL / generic USB readers via a bridge).
 * Devices cannot hold a user session, so auth = shared secret:
 *   header `x-device-secret: <DEVICE_SYNC_SECRET>` + gym code in body/query.
 * Payload: { gymCode, memberCode|phone, type: "in"|"out" }
 * Expiry/blocked members are denied automatically (same rules as QR gate).
 */
const bodySchema = z.object({
  gymCode: z.string().min(4),
  memberCode: z.string().optional(),
  phone: z.string().optional(),
  deviceSn: z.string().optional(),
  type: z.enum(["in", "out"]),
});

export async function POST(req: Request) {
  const secret = process.env.DEVICE_SYNC_SECRET?.trim();
  if (!secret) {
    return NextResponse.json(
      { error: "Device sync not configured. Set DEVICE_SYNC_SECRET." },
      { status: 503 }
    );
  }
  const provided = req.headers.get("x-device-secret") ?? "";
  const providedHash = createHash("sha256").update(provided).digest();
  const expectedHash = createHash("sha256").update(secret).digest();
  if (!timingSafeEqual(providedHash, expectedHash)) {
    return NextResponse.json({ error: "Invalid device secret" }, { status: 401 });
  }
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "Database is not configured yet" }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload (gymCode, memberCode/phone, type)" }, { status: 400 });
  }
  const { gymCode, memberCode, phone, type } = parsed.data;
  const identifier = (memberCode ?? phone ?? "").trim();
  if (!identifier) {
    return NextResponse.json({ error: "memberCode or phone required" }, { status: 400 });
  }

  // Resolve gym by short code.
  const { getDb } = await import("@/lib/db/client");
  const { gyms } = await import("@/lib/db/schema");
  const db = getDb();
  if (!db) return NextResponse.json({ error: "Database is not configured yet" }, { status: 503 });
  const allGyms = await db.select({ id: gyms.id }).from(gyms);
  const gym = allGyms.find((g) => gymCodeOf(g.id) === gymCode.trim().toUpperCase());
  if (!gym) return NextResponse.json({ error: "Unknown gym code" }, { status: 404 });

  // Owner must enable biometric attendance in Settings (default off).
  const { getGymSettings } = await import("@/lib/os/settings");
  const gymSettings = await getGymSettings(gym.id).catch(() => null);
  if (!gymSettings) {
    return NextResponse.json({ error: "Could not load gym settings" }, { status: 503 });
  }
  if (!gymSettings.attendance.biometric) {
    return NextResponse.json(
      { error: "Biometric attendance is disabled in Settings. Enable it from Owner Panel > Settings." },
      { status: 503 }
    );
  }

  // A device serial must be pinned in Settings and must match — an empty
  // configured SN never means "any device may push".
  const expectedSn = gymSettings.attendanceConfig.face.deviceSn?.trim();
  if (!expectedSn || parsed.data.deviceSn?.trim() !== expectedSn) {
    return NextResponse.json({ error: "Unknown device serial number" }, { status: 403 });
  }

  const memberId = await findMemberIdByCodeOrPhone(gym.id, identifier);
  if (!memberId) return NextResponse.json({ error: "Member not found" }, { status: 404 });

  const info = await getGateMemberInfo(gym.id, memberId);
  if (!info) return NextResponse.json({ error: "Member not found" }, { status: 404 });

  const expired = info.planEnd != null && info.planEnd < todayIST() && info.status !== "frozen";
  if (info.status === "trial" && info.source === "self-signup") {
    return NextResponse.json({ ok: false, decision: "deny", reason: "Membership awaiting owner approval", member: info.name }, { status: 403 });
  }
  if (info.status === "blocked") {
    return NextResponse.json({ ok: false, decision: "deny", reason: "Member is blocked", member: info.name }, { status: 403 });
  }
  if (expired || info.status === "expired") {
    return NextResponse.json({ ok: false, decision: "deny", reason: "Plan expired — auto-blocked at device", member: info.name }, { status: 403 });
  }

  try {
    if (type === "in") {
      const row = await checkInMember(gym.id, memberId, null, "fingerprint", {
        duplicateMinutes: gymSettings?.attendanceConfig.face.duplicateMinutes ?? 10,
      });
      return NextResponse.json({ ok: true, decision: info.status === "frozen" ? "warn" : "allow", attendanceId: row.id, member: info.name, memberCode: info.memberCode });
    }
    await checkoutByMember(gym.id, memberId);
    return NextResponse.json({ ok: true, decision: "allow", member: info.name, memberCode: info.memberCode });
  } catch (error) {
    const message = error instanceof AttendanceError ? error.message : "Attendance failed";
    return NextResponse.json({ ok: false, error: message }, { status: 422 });
  }
}

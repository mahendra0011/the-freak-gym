import { NextResponse } from "next/server";
import { getDb, isDbConfigured } from "@/lib/db/client";
import { gyms } from "@/lib/db/schema";
import { getGymSettings } from "@/lib/os/settings";
import {
  checkInMember,
  checkoutByMember,
  findMemberIdByCodeOrPhone,
} from "@/lib/os/attendance";

/**
 * ZKTeco/eSSL "iclock" push protocol (native device → server, no bridge PC).
 *
 * Device config: Server IP/domain = https://<gym-domain>/api/v1/iclock
 * (the device appends /cdata and /getrequest itself).
 *
 * POST /api/v1/iclock/cdata?SN=<serial>&options=AllLog
 * Body lines (tab separated):
 *   <user PIN>\t<YYYY-MM-DD HH:MM:SS>\t<status>\t<reserved>\t<workcode>
 * Status 1 = check-out, anything else = check-in.
 * The PIN is matched against memberCode, then phone (10-digit tail).
 *
 * Tenant resolution: the device SN must equal the Face deviceSn saved in
 * that gym's Settings — that is also the only auth the protocol has, so
 * never leave it empty on a public server. Biometric method must be ON.
 */

export const runtime = "nodejs";

const okText = (body = "OK") =>
  new NextResponse(body, { status: 200, headers: { "Content-Type": "text/plain" } });

async function gymByDeviceSn(sn: string) {
  const db = getDb();
  if (!db || !sn) return null;
  const rows = await db.select({ id: gyms.id }).from(gyms);
  const matches: { gymId: string; settings: NonNullable<Awaited<ReturnType<typeof getGymSettings>>> }[] = [];
  for (const g of rows) {
    const settings = await getGymSettings(g.id).catch(() => null);
    if (settings?.attendanceConfig.face.deviceSn.trim() === sn) {
      matches.push({ gymId: g.id, settings });
    }
  }
  // Ambiguous serial (same SN pinned in two gyms) fails closed.
  return matches.length === 1 ? matches[0] : null;
}

export async function GET() {
  return okText();
}

export async function POST(req: Request) {
  if (!isDbConfigured()) return okText("ERROR");
  const sn = new URL(req.url).searchParams.get("SN")?.trim() ?? "";
  if (!sn) return okText("ERROR");

  const match = await gymByDeviceSn(sn).catch(() => null);
  if (!match) return okText("ERROR");
  const { gymId, settings } = match;
  if (!settings.attendance.biometric) return okText("ERROR");

  const declaredLen = Number(req.headers.get("content-length") ?? 0);
  if (declaredLen > 1_048_576) return okText("ERROR");
  const text = await req.text().catch(() => "");
  if (text.length > 1_048_576) return okText("ERROR");
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 2000);

  let currentSettings = settings;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Re-validate device authorization periodically so a mid-batch
    // revocation (biometric off / SN changed) stops processing.
    if (i > 0 && i % 100 === 0) {
      const fresh = await getGymSettings(gymId).catch(() => null);
      if (
        !fresh ||
        !fresh.attendance.biometric ||
        fresh.attendanceConfig.face.deviceSn.trim() !== sn
      ) {
        break;
      }
      currentSettings = fresh;
    }
    const [pinRaw, , statusRaw] = line.split("\t");
    const pin = (pinRaw ?? "").trim();
    if (!pin) continue;
    const memberId = await findMemberIdByCodeOrPhone(gymId, pin).catch(() => null);
    if (!memberId) continue;
    try {
      if (statusRaw?.trim() === "1") {
        await checkoutByMember(gymId, memberId);
      } else {
        await checkInMember(gymId, memberId, null, "face", {
          duplicateMinutes: currentSettings.attendanceConfig.face.duplicateMinutes,
        });
      }
    } catch {
      // Expired/blocked/duplicate punches are silently denied by checkInMember.
    }
  }

  return okText();
}

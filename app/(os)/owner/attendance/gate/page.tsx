import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { attendanceSummary, listMemberOptions } from "@/lib/os/attendance";
import { getGymSettings } from "@/lib/os/settings";
import { getGateQrPayload, type GateQrPayload } from "@/lib/os/gatePin";
import GateScreen from "@/components/os/attendance/GateScreen";

export const metadata: Metadata = { title: "Gate Screen" };

export default async function GatePage() {
  const user = await requirePermission("attendance.manage");

  let memberOptions: Awaited<ReturnType<typeof listMemberOptions>> = [];
  let insideCount = 0;
  let methods = { qr: true, manual: true, card: false, pin: false, gateQr: true };
  let gateQrInitial: GateQrPayload | null = null;

  if (user.gymId && isDbConfigured()) {
    try {
      const [options, summary, settings] = await Promise.all([
        listMemberOptions(user.gymId),
        attendanceSummary(user.gymId),
        getGymSettings(user.gymId).catch(() => null),
      ]);
      memberOptions = options;
      insideCount = summary.inside;
      if (settings)
        methods = {
          qr: settings.attendance.qr,
          manual: settings.attendance.manual,
          card: settings.attendance.card,
          pin: settings.attendance.pin,
          gateQr: settings.attendance.gateQr,
        };
      if (methods.gateQr) {
        gateQrInitial = await getGateQrPayload(user.gymId).catch(() => null);
      }
    } catch {
      // DB unreachable — gate opens empty, actions will report the error
    }
  }

  return (
    <GateScreen
      memberOptions={memberOptions}
      insideCount={insideCount}
      methods={methods}
      gateQrInitial={gateQrInitial}
    />
  );
}

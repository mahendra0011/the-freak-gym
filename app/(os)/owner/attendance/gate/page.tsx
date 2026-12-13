import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { attendanceSummary, listMemberOptions } from "@/lib/os/attendance";
import GateScreen from "@/components/os/attendance/GateScreen";

export const metadata: Metadata = { title: "Gate Screen" };

export default async function GatePage() {
  const user = await requirePermission("attendance.manage");

  let memberOptions: Awaited<ReturnType<typeof listMemberOptions>> = [];
  let insideCount = 0;

  if (user.gymId && isDbConfigured()) {
    try {
      [memberOptions, { inside: insideCount }] = await Promise.all([
        listMemberOptions(user.gymId),
        attendanceSummary(user.gymId),
      ]);
    } catch {
      // DB unreachable — gate opens empty, actions will report the error
    }
  }

  return <GateScreen memberOptions={memberOptions} insideCount={insideCount} />;
}

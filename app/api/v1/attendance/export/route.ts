import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth/guard";
import { isDbConfigured } from "@/lib/db/client";
import { csvResponse, toCsv } from "@/lib/os/csv";
import {
  listFilteredAttendance,
  type AttendanceFilter,
  type AttendancePeriod,
} from "@/lib/os/attendance";

export async function GET(req: Request) {
  // Attendance export contains member PII (name, phone) - require the same
  // permission as the attendance screens, not just any staff session.
  const auth = await requireApi("attendance.manage");
  if ("response" in auth) return auth.response;
  const user = auth.user;
  if (!user.gymId || !isDbConfigured()) {
    return NextResponse.json({ code: "DB_NOT_CONFIGURED", message: "Database is not configured yet" }, { status: 503 });
  }

  const sp = new URL(req.url).searchParams;
  const filter: AttendanceFilter = {
    period: (sp.get("period") as AttendancePeriod | null) ?? "today",
    from: sp.get("from") ?? undefined,
    to: sp.get("to") ?? undefined,
    method: sp.get("method") ?? undefined,
    state: (sp.get("state") as AttendanceFilter["state"] | null) ?? "all",
    batchId: sp.get("batchId") ?? undefined,
    q: sp.get("q") ?? undefined,
  };

  const rows = await listFilteredAttendance(user.gymId, filter);
  const stamp = new Date().toISOString().slice(0, 10);
  const headers = [
    "member_code",
    "member_name",
    "phone",
    "batch",
    "method",
    "check_in",
    "check_out",
    "duration_mins",
  ];
  const data = rows.map((r) => {
    const mins = r.checkOut
      ? Math.max(0, Math.round((new Date(r.checkOut).getTime() - new Date(r.checkIn).getTime()) / 60000))
      : "";
    return [
      r.memberCode,
      r.memberName,
      r.phone ?? "",
      r.batchName ?? "",
      r.method,
      r.checkIn,
      r.checkOut ?? "",
      mins,
    ];
  });

  return csvResponse(toCsv([headers, ...data]), `attendance-${stamp}.csv`);
}

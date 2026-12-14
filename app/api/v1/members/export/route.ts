import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listMembers } from "@/lib/os/members";
import { csvResponse, toCsv } from "@/lib/os/csv";
import { formatDateIST } from "@/lib/os/format";

/** GET — download all members as CSV or Excel (?format=xlsx). */
export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user || user.role === "member") {
    return NextResponse.json({ code: "UNAUTHORIZED", message: "Login required" }, { status: 401 });
  }
  if (!user.gymId || !isDbConfigured()) {
    return NextResponse.json({ code: "DB_NOT_CONFIGURED", message: "Database is not configured yet" }, { status: 503 });
  }

  const rows = await listMembers(user.gymId);
  const headers = ["member_code", "name", "phone", "status", "joined_on", "plan_end"];
  const data = rows.map((r) => [
    r.memberCode,
    r.name,
    r.phone ?? "",
    r.status,
    r.joinedOn ? formatDateIST(r.joinedOn) : "",
    r.planEnd ? formatDateIST(r.planEnd) : "",
  ]);
  const stamp = new Date().toISOString().slice(0, 10);
  if (new URL(req.url).searchParams.get("format") === "xlsx") {
    const { xlsxResponse } = await import("@/lib/os/xlsx");
    return xlsxResponse(
      data.map((row) => Object.fromEntries(headers.map((h, i) => [h, row[i] ?? ""]))),
      `freak-members-${stamp}.xlsx`,
      "Members"
    );
  }
  return csvResponse(toCsv([headers, ...data]), `freak-members-${stamp}.csv`);
}

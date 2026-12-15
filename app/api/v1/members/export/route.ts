import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth/guard";
import { isDbConfigured } from "@/lib/db/client";
import { listMembers } from "@/lib/os/members";
import { csvResponse, toCsv } from "@/lib/os/csv";
import { formatDateIST } from "@/lib/os/format";

/** GET — download all members as CSV or Excel (?format=xlsx). */
export async function GET(req: Request) {
  const auth = await requireApi("members.view");
  if ("response" in auth) return auth.response;
  const user = auth.user;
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

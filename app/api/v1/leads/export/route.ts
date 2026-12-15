import { NextResponse } from "next/server";
import { requireApi } from "@/lib/auth/guard";
import { isDbConfigured } from "@/lib/db/client";
import { listLeads } from "@/lib/os/leads";
import { csvResponse, toCsv } from "@/lib/os/csv";
import { formatDateIST, formatDateTimeIST } from "@/lib/os/format";

/** GET — download all enquiries/leads as CSV or Excel (?format=xlsx). */
export async function GET(req: Request) {
  const auth = await requireApi("crm.manage");
  if ("response" in auth) return auth.response;
  const user = auth.user;
  if (!user.gymId || !isDbConfigured()) {
    return NextResponse.json({ code: "DB_NOT_CONFIGURED", message: "Database is not configured yet" }, { status: 503 });
  }

  const rows = await listLeads(user.gymId);
  const headers = ["name", "phone", "source", "interest", "temperature", "stage", "follow_up_date", "created_at"];
  const data = rows.map((r) => [
    r.name,
    r.phone,
    r.source ?? "",
    r.interest ?? "",
    r.temperature,
    r.stage,
    r.followUpDate ? formatDateIST(r.followUpDate) : "",
    formatDateTimeIST(r.createdAt),
  ]);

  const format = new URL(req.url).searchParams.get("format");
  const stamp = new Date().toISOString().slice(0, 10);
  if (format === "xlsx") {
    const { xlsxResponse } = await import("@/lib/os/xlsx");
    return xlsxResponse(
      data.map((row) => Object.fromEntries(headers.map((h, i) => [h, row[i] ?? ""]))),
      `freak-leads-${stamp}.xlsx`,
      "Leads"
    );
  }

  const csv = toCsv([headers, ...data]);
  return csvResponse(csv, `freak-leads-${stamp}.csv`);
}

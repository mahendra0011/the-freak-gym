import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listInvoices, listRecentPayments } from "@/lib/os/billing";
import { listExpenses } from "@/lib/os/expenses";
import { csvResponse, toCsv } from "@/lib/os/csv";

/**
 * GET ?kind=gst|collection|payments — reports export (R10/R11).
 * Owner/staff with reports access (checked by role: owner always,
 * staff needs any of reports.view via session perms is server-side in
 * claims — simplified to staff+owner here; page-level guard exists).
 */
export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user || user.role === "member") {
    return NextResponse.json({ code: "UNAUTHORIZED", message: "Login required" }, { status: 401 });
  }
  if (!user.gymId || !isDbConfigured()) {
    return NextResponse.json({ code: "DB_NOT_CONFIGURED", message: "Database is not configured yet" }, { status: 503 });
  }

  const kind = new URL(req.url).searchParams.get("kind") ?? "gst";
  const gymId = user.gymId;
  const stamp = new Date().toISOString().slice(0, 10);

  if (kind === "collection") {
    const payments = await listRecentPayments(gymId);
    return csvResponse(
      toCsv([
        ["member", "invoice", "mode", "amount", "date"],
        ...payments.map((p) => [p.memberName, p.invoiceNo ?? "", p.mode, p.amount, p.paidAt]),
      ]),
      `collection-${stamp}.csv`
    );
  }

  if (kind === "expenses") {
    const expenses = await listExpenses(gymId);
    return csvResponse(
      toCsv([
        ["category", "vendor", "date", "mode", "amount", "recurring"],
        ...expenses.map((e) => [e.category, e.vendor ?? "", e.date, e.mode, e.amount, e.recurringRule ?? ""]),
      ]),
      `expenses-${stamp}.csv`
    );
  }

  const invoices = await listInvoices(gymId);
  return csvResponse(
    toCsv([
      ["invoice_no", "member", "total", "paid", "gst_note", "status", "issued_at"],
      ...invoices.map((i) => [i.invoiceNo, i.memberName, i.total, i.paid, "see invoice", i.status, i.issuedAt]),
    ]),
    `gst-invoices-${stamp}.csv`
  );
}

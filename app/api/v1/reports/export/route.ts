import { NextResponse } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listInvoices, listRecentPayments } from "@/lib/os/billing";
import { listExpenses } from "@/lib/os/expenses";
import { listMembers } from "@/lib/os/members";
import { csvResponse, toCsv } from "@/lib/os/csv";
import { getReports, type DueWindow, type ReportPeriod, type ReportsFilter } from "@/lib/os/reports";
import { getGymSettings } from "@/lib/os/settings";
import { buildPnlPdf } from "@/lib/os/pdf";

/**
 * GET ?kind=gst|collection|expenses|plan-due|dues|members|pl-pdf
 * Respects filter params (period, from, to, mode, dueWindow, planId, branchId).
 */
export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user || user.role === "member") {
    return NextResponse.json({ code: "UNAUTHORIZED", message: "Login required" }, { status: 401 });
  }
  if (!user.gymId || !isDbConfigured()) {
    return NextResponse.json({ code: "DB_NOT_CONFIGURED", message: "Database is not configured yet" }, { status: 503 });
  }

  const sp = new URL(req.url).searchParams;
  const kind = sp.get("kind") ?? "gst";
  const format = sp.get("format");
  const gymId = user.gymId;
  const stamp = new Date().toISOString().slice(0, 10);

  const filter: ReportsFilter = {
    period: (sp.get("period") as ReportPeriod | null) ?? undefined,
    from: sp.get("from") ?? undefined,
    to: sp.get("to") ?? undefined,
    mode: sp.get("mode") ?? undefined,
    dueWindow: (sp.get("dueWindow") as DueWindow | null) ?? undefined,
    planId: sp.get("planId") ?? undefined,
    branchId: sp.get("branchId") ?? undefined,
  };

  const respond = async (
    headers: string[],
    data: (string | number)[][],
    baseName: string,
    sheet: string
  ) => {
    if (format === "xlsx") {
      const { xlsxResponse } = await import("@/lib/os/xlsx");
      return xlsxResponse(
        data.map((row) => Object.fromEntries(headers.map((h, i) => [h, row[i] ?? ""]))),
        `${baseName}-${stamp}.xlsx`,
        sheet
      );
    }
    return csvResponse(toCsv([headers, ...data]), `${baseName}-${stamp}.csv`);
  };

  if (kind === "pl-pdf") {
    const [report, gym] = await Promise.all([
      getReports(gymId, filter),
      getGymSettings(gymId),
    ]);
    const doc = buildPnlPdf({
      gymName: gym?.name ?? "THE FREAK GYM",
      gymAddress: gym?.address ?? null,
      gymGstNo: gym?.gstNo ?? null,
      periodLabel: report.periodLabel,
      fromDate: report.fromDate,
      toDate: report.toDate,
      collection: report.collectionMonth,
      expenses: report.expensesMonth,
      profit: report.profitMonth,
      duesPending: report.duesPending,
      activeMembers: report.activeMembers,
      newJoins: report.newJoinsMonth,
      byMode: report.byMode,
      expenseByCategory: report.expenseByCategory,
      planBreakdown: report.planBreakdown,
      currency: gym?.currency ?? "INR",
    });
    const buffer = await renderToBuffer(doc);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="freak-gym-pnl-${stamp}.pdf"`,
      },
    });
  }

  if (kind === "plan-due") {
    const report = await getReports(gymId, filter);
    return respond(
      ["member", "phone", "plan", "expiry_date"],
      report.planDue.map((r) => [r.name, r.phone ?? "", r.plan ?? "", r.till]),
      "plan-due",
      "Plan Due"
    );
  }

  if (kind === "dues") {
    const report = await getReports(gymId, filter);
    return respond(
      ["invoice_no", "member", "phone", "amount_due", "due_date", "days_overdue"],
      report.duesList.map((d) => [d.invoiceNo, d.memberName, d.phone ?? "", d.amount, d.dueDate, d.daysOverdue]),
      "pending-dues",
      "Pending Dues"
    );
  }

  if (kind === "members") {
    const memberRows = await listMembers(gymId);
    return respond(
      ["member_code", "name", "phone", "status", "joined_on", "batch", "plan_end", "has_dues"],
      memberRows.map((m) => [
        m.memberCode,
        m.name,
        m.phone ?? "",
        m.status,
        m.joinedOn,
        m.batchName ?? "",
        m.planEnd ?? "",
        m.hasDues ? "yes" : "no",
      ]),
      "members-list",
      "Members"
    );
  }

  if (kind === "collection") {
    const payments = await listRecentPayments(gymId);
    const filtered = payments.filter((p) => {
      const d = p.paidAt.slice(0, 10);
      if (filter.from && d < filter.from) return false;
      if (filter.to && d > filter.to) return false;
      if (filter.mode && filter.mode !== "all" && p.mode !== filter.mode) return false;
      return true;
    });
    return respond(
      ["member", "invoice", "mode", "amount", "date"],
      filtered.map((p) => [p.memberName, p.invoiceNo ?? "", p.mode, p.amount, p.paidAt]),
      "collection",
      "Collection"
    );
  }

  if (kind === "expenses") {
    const expenses = await listExpenses(gymId);
    const filtered = expenses.filter((e) => {
      if (filter.from && e.date < filter.from) return false;
      if (filter.to && e.date > filter.to) return false;
      if (filter.mode && filter.mode !== "all" && e.mode !== filter.mode) return false;
      return true;
    });
    return respond(
      ["category", "vendor", "date", "mode", "amount", "recurring"],
      filtered.map((e) => [e.category, e.vendor ?? "", e.date, e.mode, e.amount, e.recurringRule ?? ""]),
      "expenses",
      "Expenses"
    );
  }

  const invoices = await listInvoices(gymId);
  const filteredInv = invoices.filter((i) => {
    const d = i.issuedAt.slice(0, 10);
    if (filter.from && d < filter.from) return false;
    if (filter.to && d > filter.to) return false;
    return true;
  });
  return respond(
    ["invoice_no", "member", "total", "paid", "gst_note", "status", "issued_at"],
    filteredInv.map((i) => [i.invoiceNo, i.memberName, i.total, i.paid, "see invoice", i.status, i.issuedAt]),
    "gst-invoices",
    "Invoices"
  );
}

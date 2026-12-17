import { eq } from "drizzle-orm";
import { apiError, requireApi } from "@/lib/auth/guard";
import { currentPermissions } from "@/lib/auth/session";
import { withTenant } from "@/lib/db/client";
import { gyms } from "@/lib/db/schema";
import { isUuid } from "@/lib/os/store/api";
import { pdfResponse, renderStoreDocPdf } from "@/lib/os/store/pdf";
import { getPayslipForPdf } from "@/lib/os/staff-hr";
import { formatINR } from "@/lib/os/format";

/**
 * GET /api/v1/staff/payslips/[id]/pdf
 * Salary slip PDF. Owner / staff.manage wale sabki, baaki staff only apni.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApi("members.view");
  if ("response" in auth) return auth.response;
  const user = auth.user;
  if (!user.gymId) return apiError(400, "NO_GYM", "No gym assigned");
  const { id } = await params;
  if (!isUuid(id)) return apiError(400, "INVALID_ID", "Invalid id");

  const slip = await getPayslipForPdf(user.gymId, id);
  if (!slip) return apiError(404, "NOT_FOUND", "Payslip not found");

  if (user.role !== "owner") {
    const perms = await currentPermissions(user);
    const canManage = perms.includes("staff.manage");
    if (!canManage && slip.userId !== user.id) return apiError(403, "FORBIDDEN", "Not allowed");
  }

  const [gym] = await withTenant(user.gymId, (tx) =>
    tx.select({ name: gyms.name }).from(gyms).where(eq(gyms.id, user.gymId as string)).limit(1)
  );

  const rows: Record<string, string>[] = [
    { component: "Base salary", amount: formatINR(slip.baseSalary, { decimals: true }) },
    { component: `Overtime (${slip.overtimeHours}h)`, amount: formatINR(slip.overtimePay, { decimals: true }) },
    { component: "PT / session earnings", amount: formatINR(slip.ptEarnings, { decimals: true }) },
    { component: "Commission", amount: formatINR(slip.commissionAmount, { decimals: true }) },
    { component: "Bonus / incentive", amount: formatINR(slip.bonus, { decimals: true }) },
    { component: "Absent deduction", amount: `- ${formatINR(slip.absentDeduction, { decimals: true })}` },
    { component: "Late deduction", amount: `- ${formatINR(slip.lateDeduction, { decimals: true })}` },
    { component: "Advance recovery", amount: `- ${formatINR(slip.advanceRecovery, { decimals: true })}` },
    { component: "Other deduction", amount: `- ${formatINR(slip.otherDeduction, { decimals: true })}` },
  ];

  const buf = await renderStoreDocPdf({
    title: "PAYSLIP",
    docNo: `${slip.month} · ${slip.staffName}`,
    storeName: gym?.name ?? "were FREAK GYM",
    meta: [
      { label: "Staff", value: `${slip.staffName}${slip.employeeId ? ` (${slip.employeeId})` : ""}` },
      { label: "Month", value: slip.month },
      { label: "Status", value: slip.status.toUpperCase() },
      { label: "Days", value: `${slip.presentDays} present · ${slip.absentDays} absent · ${slip.paidLeaveDays + slip.unpaidLeaveDays} leave` },
    ],
    columns: [
      { key: "component", label: "Component", width: 65 },
      { key: "amount", label: "Amount (₹)", width: 35, align: "right" },
    ],
    rows,
    totals: [
      { label: "Gross", value: formatINR(slip.gross, { decimals: true }) },
      { label: "Deductions", value: `- ${formatINR(slip.deductions, { decimals: true })}` },
      { label: "Net payable", value: formatINR(slip.net, { decimals: true }) },
      { label: "Paid", value: formatINR(slip.paidAmount, { decimals: true }) },
      { label: "Balance", value: formatINR(Math.max(0, slip.net - slip.paidAmount), { decimals: true }) },
    ],
    footer: "Computer generated payslip.\nSalary details confidential are.",
  });
  return pdfResponse(buf, `payslip-${slip.month}-${slip.staffName.replace(/\s+/g, "-").toLowerCase()}.pdf`, true);
}

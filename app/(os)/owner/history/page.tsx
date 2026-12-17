import type { Metadata } from "next";
import PageHeader from "@/components/os/PageHeader";
import HistoryView, { type HistoryData } from "@/components/os/owner/HistoryView";
import { hasPermission } from "@/lib/auth/permissions";
import { currentPermissions, requireStaff } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listTodayAttendance } from "@/lib/os/attendance";
import { listRecentPayments, listRecentPlanEvents } from "@/lib/os/billing";
import { listAuditLogs } from "@/lib/os/staff";
import { formatDateIST, formatDateTimeIST, formatINR } from "@/lib/os/format";

export const metadata: Metadata = { title: "History" };

const DEMO_DATA: HistoryData = {
  checkins: [
    { member: "Aarav Sharma", id: "FRK-0142", time: "14 Dec · 6:42 PM", method: "QR Gate" },
    { member: "Priya Verma", id: "FRK-0208", time: "14 Dec · 6:15 PM", method: "QR Gate" },
    { member: "Kabir Patel", id: "FRK-0094", time: "14 Dec · 5:50 PM", method: "Manual" },
  ],
  payments: [
    { id: "demo-pay-1", invoiceId: null, receipt: "FRK-REC-482910", member: "Aarav Sharma", amount: "₹3,500", mode: "UPI", date: "14 Dec 2026" },
    { id: "demo-pay-2", invoiceId: null, receipt: "FRK-REC-482909", member: "Neha Gupta", amount: "₹12,000", mode: "Card", date: "13 Dec 2026" },
  ],
  plans: [
    { member: "Aarav Sharma", action: "Renewed Quarterly Plan", date: "14 Dec 2026" },
    { member: "Arjun Tiwari", action: "Frozen for 15 days", date: "12 Dec 2026" },
  ],
  audit: [
    { actor: "Demo Owner", action: "Approved Diet Plan for Priya Singh", time: "14 Dec · 4:10 PM" },
    { actor: "Demo Owner", action: "Updated Website Hero Section", time: "14 Dec · 2:30 PM" },
  ],
};

export default async function OwnerHistoryPage() {
  const user = await requireStaff();
  const perms = await currentPermissions(user);
  // Payments aur audit sirf relevant permission wale staff ko dikhein.
  const canMoney =
    hasPermission({ role: user.role, perms }, "reports.revenue") ||
    hasPermission({ role: user.role, perms }, "billing.collect");
  const canAudit = hasPermission({ role: user.role, perms }, "audit.view");
  let data: HistoryData = {
    checkins: [],
    payments: [],
    plans: [],
    audit: [],
  };

  if (user.gymId && isDbConfigured()) {
    try {
      const [attRows, payRows, planRows, auditRows] = await Promise.all([
        listTodayAttendance(user.gymId),
        listRecentPayments(user.gymId),
        listRecentPlanEvents(user.gymId, 20),
        listAuditLogs(user.gymId),
      ]);
      data = {
        checkins: attRows.map((a) => ({
          member: a.memberName,
          id: a.memberCode,
          time: new Date(a.checkIn).toLocaleString("en-IN", {
            day: "2-digit",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "Asia/Kolkata",
          }),
          method: a.method.toUpperCase(),
        })),
        payments: canMoney
          ? payRows.map((p) => ({
              id: p.id,
              invoiceId: p.invoiceId,
              receipt: p.invoiceNo ?? p.id.slice(0, 8).toUpperCase(),
              member: p.memberName,
              amount: formatINR(Number(p.amount)),
              mode: p.mode.toUpperCase(),
              date: formatDateIST(String(p.paidAt).slice(0, 10)),
            }))
          : [],
        plans: planRows.map((pl) => ({
          member: pl.memberName,
          action: pl.action,
          date: formatDateIST(pl.date),
        })),
        audit: canAudit
          ? auditRows.map((a) => ({
              actor: a.actorName ?? "System",
              action: `${a.action} · ${a.entity}`,
              time: formatDateTimeIST(a.at),
            }))
          : [],
      };
    } catch {
      // fallback to demo data
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader
        eyebrow="THE FREAK GYM · LOGS"
        title="Gym History"
        subtitle="Complete history of member check-ins, payments, plan changes, and admin actions."
      />
      <HistoryView data={data} />
    </div>
  );
}

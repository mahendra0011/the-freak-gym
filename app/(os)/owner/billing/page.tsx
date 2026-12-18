import type { Metadata } from "next";
import { AlertTriangle, IndianRupee, TrendingUp, Wallet } from "lucide-react";
import { currentPermissions, requirePermission } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { isDbConfigured } from "@/lib/db/client";
import {
  billingSummary,
  listDues,
  listInvoices,
  listRecentPayments,
  type BillingSummary,
  type DueRow,
  type InvoiceRow,
  type PaymentRow,
} from "@/lib/os/billing";
import { formatINR } from "@/lib/os/format";
import BillingTabs from "@/components/os/billing/BillingTabs";
import PageHeader from "@/components/os/PageHeader";
import StatCard from "@/components/os/StatCard";
import CashBookCard from "@/components/os/billing/CashBookCard";
import { getTodayCashBook, type CashBookView } from "@/lib/os/ops";
import { todayIST } from "@/lib/os/membership";

export const metadata: Metadata = { title: "Billing" };

const DEMO_SUMMARY: BillingSummary = {
  todayCollection: 24500,
  monthCollection: 182000,
  duesPending: 38200,
  duesCount: 14,
};

const DEMO_DUES: DueRow[] = [
  {
    id: "demo-due-1",
    invoiceId: "11111111-1111-4111-8111-111111111111",
    invoiceNo: "FRK/25-26/0001",
    memberName: "Amit Kumar",
    phone: "9988776655",
    amount: "2500.00",
    paid: "0.00",
    total: "2500.00",
    dueDate: "2026-11-30",
    status: "pending",
    balance: "2500.00",
  },
  {
    id: "demo-due-2",
    invoiceId: "22222222-2222-4222-8222-222222222222",
    invoiceNo: "FRK/25-26/0004",
    memberName: "Rohit Yadav",
    phone: "9123456780",
    amount: "1200.00",
    paid: "600.00",
    total: "1800.00",
    dueDate: "2026-12-10",
    status: "pending",
    balance: "1200.00",
  },
];

const DEMO_PAYMENTS: PaymentRow[] = [
  {
    id: "demo-pay-1",
    invoiceId: null,
    amount: "3000.00",
    mode: "upi",
    paidAt: "2026-12-13T06:30:00.000Z",
    memberName: "Neha Sahu",
    invoiceNo: "FRK/25-26/0007",
  },
  {
    id: "demo-pay-2",
    invoiceId: null,
    amount: "1500.00",
    mode: "cash",
    paidAt: "2026-12-13T04:12:00.000Z",
    memberName: "Vikas Patel",
    invoiceNo: "FRK/25-26/0006",
  },
];

const DEMO_INVOICES: InvoiceRow[] = [
  {
    id: "demo-inv-1",
    invoiceNo: "FRK/25-26/0007",
    memberName: "Neha Sahu",
    total: "3000.00",
    paid: "3000.00",
    status: "paid",
    issuedAt: "2026-12-13T06:29:00.000Z",
  },
  {
    id: "demo-inv-2",
    invoiceNo: "FRK/25-26/0004",
    memberName: "Rohit Yadav",
    total: "1800.00",
    paid: "600.00",
    status: "partially_paid",
    issuedAt: "2026-12-01T05:00:00.000Z",
  },
];

export default async function BillingPage() {
  const user = await requirePermission("billing.collect");
  const perms = await currentPermissions(user);
  const canRevenue = hasPermission({ role: user.role, perms }, "reports.revenue");

  let summary = DEMO_SUMMARY;
  let dues = DEMO_DUES;
  let payments = DEMO_PAYMENTS;
  let invoices = DEMO_INVOICES;
  let cashBook: CashBookView = { date: todayIST(), opening: 0, closing: 2450, difference: 0, closed: false };
  let demo = true;

  if (user.gymId && isDbConfigured()) {
    demo = false;
    summary = { todayCollection: 0, monthCollection: 0, duesPending: 0, duesCount: 0 };
    dues = [];
    payments = [];
    invoices = [];
    cashBook = { date: todayIST(), opening: 0, closing: 0, difference: 0, closed: false };
    try {
      [summary, dues, payments, invoices, cashBook] = await Promise.all([
        billingSummary(user.gymId),
        listDues(user.gymId),
        canRevenue ? listRecentPayments(user.gymId) : Promise.resolve([]),
        listInvoices(user.gymId),
        getTodayCashBook(user.gymId),
      ]);
    } catch {
      // keep the live empty state; a DB error must never show demo rows
    }
  }

  const money = (n: number) => (canRevenue ? formatINR(n) : "Hidden");
  const stats = [
    {
      label: "Today's collection",
      value: money(summary.todayCollection),
      icon: IndianRupee,
      accent: "text-[#00e676]",
    },
    {
      label: "This month",
      value: money(summary.monthCollection),
      icon: TrendingUp,
      accent: "text-[#0a8cff]",
    },
    {
      label: "Dues pending",
      value: money(summary.duesPending),
      icon: AlertTriangle,
      accent: "text-amber-400",
    },
    {
      label: "Pending invoices",
      value: String(summary.duesCount),
      icon: Wallet,
      accent: "text-[#7cc4ff]",
    },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader
        eyebrow="Money"
        title="Billing"
        subtitle="Payments, dues aging, invoices and cash book."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, accent }) => (
          <StatCard key={label} label={label} value={value} icon={Icon} accent={accent} />
        ))}
      </div>

      <CashBookCard book={cashBook} hideFigures={!canRevenue} />

      <BillingTabs dues={dues} payments={payments} invoices={invoices} demo={demo} isOwner={user.role === "owner"} />
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { hasPermission } from "@/lib/auth/permissions";
import { currentPermissions, requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { billingSummary, listInvoices } from "@/lib/os/billing";
import { listJoinRequests } from "@/lib/os/members";
import { listAdminOrders } from "@/lib/os/store/member-orders";
import { getStoreSettings } from "@/lib/os/store/core";
import { listCoupons } from "@/lib/os/store/coupons";
import { formatDateIST, formatINR } from "@/lib/os/format";
import { Empty, ModuleHeader, Panel, StatGrid, Tag } from "@/components/os/owner/OwnerModule";
import StoreOrdersBoard from "@/components/os/store/StoreOrdersBoard";
import OrderSettingsCard from "@/components/os/store/OrderSettingsCard";
import CouponsCard from "@/components/os/store/CouponsCard";

export const metadata: Metadata = { title: "Orders" };

const STATUS_TABS = [
  { id: "all", label: "All" },
  { id: "payment_submitted", label: "Payment Submitted" },
  { id: "payment_pending", label: "Payment Pending" },
  { id: "need_correction", label: "Need Correction" },
  { id: "confirmed", label: "Confirmed" },
  { id: "ready_for_pickup", label: "Ready" },
  { id: "completed", label: "Completed" },
  { id: "rejected", label: "Rejected" },
  { id: "cancelled", label: "Cancelled" },
];

const MAIN_TABS = [
  { id: "product", label: "Product Orders", href: "/owner/store/orders" },
  { id: "gym", label: "Gym Orders", href: "/owner/store/orders?tab=gym" },
];

function MainTabSwitch({ active }: { active: "product" | "gym" }) {
  return (
    <div className="flex w-fit gap-1 rounded-xl border border-os-line bg-os-surface p-1">
      {MAIN_TABS.map((t) => (
        <Link
          key={t.id}
          href={t.href}
          className={`rounded-lg px-4 py-1.5 text-[11.5px] font-semibold transition ${
            active === t.id ? "bg-os-accent text-white" : "text-os-secondary hover:text-os-text"
          }`}
        >
          {t.label}
        </Link>
      ))}
    </div>
  );
}

export default async function StoreOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; status?: string }>;
}) {
  const user = await requirePermission("store.pos");
  const { tab, status } = await searchParams;
  const activeTab: "product" | "gym" = tab === "gym" ? "gym" : "product";
  const active = STATUS_TABS.some((t) => t.id === status) ? status! : "all";

  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        <ModuleHeader title="Orders" desc="Gym and store orders in one place." />
        <Panel><Empty title="Orders are not available" hint="Gym account + database configuration is required." /></Panel>
      </div>
    );
  }

  const perms = await currentPermissions(user);
  const canMoney =
    hasPermission({ role: user.role, perms }, "reports.revenue") ||
    hasPermission({ role: user.role, perms }, "billing.collect");
  const canMembers = hasPermission({ role: user.role, perms }, "members.view");

  if (activeTab === "gym") {
    const [summary, invoices, joins] = await Promise.all([
      canMoney ? billingSummary(user.gymId) : null,
      canMoney ? listInvoices(user.gymId) : [],
      canMembers ? listJoinRequests(user.gymId) : [],
    ]);
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        <ModuleHeader title="Orders" desc="Gym-side orders: membership requests, invoices and dues." />
        <MainTabSwitch active="gym" />

        <StatGrid
          items={[
            { label: "Pending membership requests", value: joins.length },
            ...(summary
              ? [
                  { label: "Collected today", value: formatINR(summary.todayCollection) },
                  { label: "Dues pending", value: formatINR(summary.duesPending), hint: `${summary.duesCount} invoices` },
                ]
              : []),
          ]}
        />

        <div className="flex flex-wrap gap-2">
          <Link href="/owner/approvals" className="os-btn os-btn-secondary os-btn-sm">Membership approvals</Link>
          <Link href="/owner/billing" className="os-btn os-btn-secondary os-btn-sm">Billing &amp; invoices</Link>
          <Link href="/owner/dues" className="os-btn os-btn-secondary os-btn-sm">Dues</Link>
          <Link href="/owner/plans" className="os-btn os-btn-secondary os-btn-sm">Plans</Link>
        </div>

        <Panel title={`Membership Requests (${joins.length})`}>
          {!canMembers ? (
            <Empty title="Permission required" hint="You need the membership view permission to see membership requests." />
          ) : joins.length === 0 ? (
            <Empty title="No pending membership requests" hint="Applications from QR / gym code will appear here." />
          ) : (
            <div className="divide-y divide-os-line/70">
              {joins.map((j) => (
                <div key={j.memberId} className="flex flex-wrap items-center justify-between gap-2 p-4">
                  <div>
                    <p className="text-sm font-semibold text-os-text">
                      {j.name} <span className="font-mono text-[10px] text-os-accent">{j.appNo}</span>
                    </p>
                    <p className="text-[11px] text-os-muted">
                      {j.phone ? `+91 ${j.phone}` : "No phone"}
                      {j.planName ? ` · ${j.planName}` : ""}
                      {j.paidAmount ? ` · Paid ₹${j.paidAmount}` : ""}
                      {j.totalAmount ? ` / ₹${j.totalAmount}` : ""}
                      {` · ${formatDateIST(j.joinedOn)}`}
                    </p>
                  </div>
                  <Link href="/owner/approvals" className="os-btn os-btn-primary os-btn-sm">Review</Link>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel title="Recent Membership Invoices">
          {!canMoney ? (
            <Empty title="Revenue hidden" hint="Invoices dekhne for revenue/billing permission is required." />
          ) : invoices.length === 0 ? (
            <Empty title="No invoices yet" hint="Membership invoices are generated from billing." />
          ) : (
            <div className="divide-y divide-os-line/70">
              {invoices.slice(0, 10).map((inv) => (
                <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
                  <div>
                    <p className="text-sm font-semibold text-os-text">
                      {inv.invoiceNo} · {inv.memberName}
                    </p>
                    <p className="text-[11px] text-os-muted">
                      {formatDateIST(inv.issuedAt.slice(0, 10))} · Total {formatINR(Number(inv.total))} · Paid {formatINR(Number(inv.paid))}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Tag tone={inv.status === "paid" ? "ok" : inv.status === "void" ? "bad" : "warn"}>{inv.status}</Tag>
                    <Link href={`/owner/billing/invoices/${inv.id}`} className="os-btn os-btn-secondary os-btn-sm">Open</Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>
    );
  }

  const [orders, settings, coupons] = await Promise.all([
    listAdminOrders(user.gymId, active),
    getStoreSettings(user.gymId),
    listCoupons(user.gymId),
  ]);
  const canEditOrderSettings = hasPermission({ role: user.role, perms }, "store.settings");
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <ModuleHeader
        title="Orders"
        desc="Online orders from the member app - verify payment proof, then confirm, reject or hand over."
      />
      <MainTabSwitch active="product" />
      <OrderSettingsCard
        reserveMinutes={settings.orderReserveMinutes}
        pickupInstructions={settings.orderPickupInstructions}
        canEdit={canEditOrderSettings}
      />
      {canEditOrderSettings && <CouponsCard coupons={coupons} />}
      <StoreOrdersBoard orders={orders} tabs={STATUS_TABS} active={active} />
    </div>
  );
}

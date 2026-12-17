import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowUpRight, BarChart3, IndianRupee, Package, Receipt, ShoppingCart, Truck, Wallet } from "lucide-react";
import { hasPermission } from "@/lib/auth/permissions";
import { currentPermissions, requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getStoreDashboard } from "@/lib/os/store/reports";
import { formatINR } from "@/lib/os/format";
import { Empty, ModuleHeader, Panel, StatGrid, Table, Tag } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Store Dashboard" };

export default async function StoreDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const user = await requirePermission("store.dashboard");
  const sp = await searchParams;
  if (!user.gymId || !isDbConfigured()) {
    return (
      <div className="mx-auto max-w-7xl space-y-5">
        <ModuleHeader title="Store Dashboard" desc="Store module ke liye gym account + database zaroori hai." />
        <Panel>
          <Empty title="Store data available nahi hai" hint="Ye account kisi gym se linked nahi hai ya database configure nahi hai." />
        </Panel>
      </div>
    );
  }
  const perms = await currentPermissions(user);
  const canProfit = hasPermission({ role: user.role, perms }, "store.profit.view");
  const canCost = hasPermission({ role: user.role, perms }, "store.cost.view");
  const range = sp.range === "30" ? 30 : 7;
  const d = await getStoreDashboard(user.gymId, range, canProfit);
  const maxGraph = Math.max(1, ...d.graph.map((g) => g.total));

  const statItems: { label: string; value: string | number; hint?: string }[] = [
    { label: "Today's sales", value: formatINR(d.todaySales), hint: `${d.todayBills} bills` },
    { label: `Last ${range} days`, value: formatINR(d.rangeSales), hint: `${d.rangeBills} bills` },
  ];
  if (canProfit) {
    statItems.push({ label: "Today's gross profit", value: formatINR(d.todayProfit ?? 0), hint: `Last ${range}d: ${formatINR(d.rangeProfit ?? 0)}` });
  }
  statItems.push(
    { label: "Pending dues", value: formatINR(d.pendingDues), hint: `${d.pendingDuesCount} bills` },
    { label: "Supplier payable", value: formatINR(d.supplierPayable), hint: canCost ? "Due minus advances" : undefined },
    { label: "Low stock", value: d.lowStockCount, hint: `${d.outOfStockCount} out of stock` },
    { label: "Expiring lots", value: d.expiry.d30 + d.expiry.d60 + d.expiry.d90, hint: `30d: ${d.expiry.d30} · 60d: ${d.expiry.d60} · 90d: ${d.expiry.d90}` }
  );

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <ModuleHeader
        title="Store Dashboard"
        desc="Supplements, shakers, gym wear & accessories ka poora hisaab — memberships se alag."
        action={
          <div className="flex flex-wrap gap-2">
            <Link href="/owner/store/pos" className="os-btn os-btn-primary os-btn-sm">
              <ShoppingCart className="h-3.5 w-3.5" /> Open POS
            </Link>
            <Link href="/owner/store/purchases/new" className="os-btn os-btn-secondary os-btn-sm">
              <Truck className="h-3.5 w-3.5" /> New Purchase
            </Link>
          </div>
        }
      />

      <StatGrid items={statItems} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel
          title={`Sales — last ${range} days`}
          className="lg:col-span-2"
          action={
            <div className="flex gap-1">
              <Link href="/owner/store?range=7" className={`os-btn os-btn-sm ${range === 7 ? "os-btn-primary" : "os-btn-ghost"}`}>7d</Link>
              <Link href="/owner/store?range=30" className={`os-btn os-btn-sm ${range === 30 ? "os-btn-primary" : "os-btn-ghost"}`}>30d</Link>
            </div>
          }
        >
          <div className="flex h-44 items-end gap-1.5 px-4 pt-4 pb-3">
            {d.graph.map((g) => (
              <div key={g.date} className="group flex min-w-0 flex-1 flex-col items-center gap-1" title={`${g.date}: ${formatINR(g.total)} (${g.bills} bills)`}>
                <span className="text-[9px] font-medium text-os-muted tabular-nums opacity-0 group-hover:opacity-100">
                  {g.total > 0 ? formatINR(g.total) : ""}
                </span>
                <div
                  className="w-full max-w-[34px] rounded-t-md bg-os-accent/70 transition group-hover:bg-os-accent"
                  style={{ height: `${Math.max(g.total > 0 ? 4 : 1, (g.total / maxGraph) * 120)}px` }}
                />
                <span className="text-[9px] text-os-muted">{g.date.slice(8)}</span>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Quick actions">
          <div className="grid gap-2 p-3">
            {[
              { href: "/owner/store/pos", label: "POS Billing", icon: ShoppingCart },
              { href: "/owner/store/products/new", label: "Add Product", icon: Package },
              { href: "/owner/store/purchases/new", label: "Purchase Entry", icon: Truck },
              { href: "/owner/store/sales/pending", label: "Collect Dues", icon: Wallet },
              { href: "/owner/store/inventory", label: "Stock & Batches", icon: AlertTriangle },
              { href: "/owner/store/reports", label: "Reports", icon: BarChart3 },
            ].map((q) => (
              <Link
                key={q.href}
                href={q.href}
                className="flex items-center justify-between rounded-xl border border-os-line bg-os-surface-inset/40 px-3 py-2.5 text-[12.5px] font-medium text-os-text transition hover:border-os-accent/40 hover:bg-os-raised"
              >
                <span className="inline-flex items-center gap-2">
                  <q.icon className="h-3.5 w-3.5 text-os-accent" /> {q.label}
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 text-os-muted" />
              </Link>
            ))}
          </div>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel title="Recent bills" className="lg:col-span-2">
          {d.recentSales.length === 0 ? (
            <Empty title="Abhi koi store bill nahi hai" hint="Pehla bill POS se banao." />
          ) : (
            <Table head={["Invoice", "Customer", "Total", "Status", "Time"]}>
              {d.recentSales.map((s) => (
                <tr key={s.id} className="hover:bg-os-raised/50">
                  <td className="px-4 py-2.5 font-semibold text-os-text">
                    <Link href={`/owner/store/sales/${s.id}`} className="hover:text-os-accent">{s.invoiceNo}</Link>
                  </td>
                  <td className="px-4 py-2.5 text-os-secondary">{s.customerName ?? "Walk-in"}</td>
                  <td className="px-4 py-2.5 font-medium text-os-text tabular-nums">{formatINR(s.total)}</td>
                  <td className="px-4 py-2.5">
                    <Tag tone={s.status === "paid" ? "ok" : s.status === "cancelled" ? "bad" : "warn"}>{s.status}</Tag>
                  </td>
                  <td className="px-4 py-2.5 text-[11px] text-os-muted">
                    {new Date(s.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "numeric", minute: "2-digit" })}
                  </td>
                </tr>
              ))}
            </Table>
          )}
        </Panel>

        <div className="space-y-4">
          <Panel title="Top products">
            {d.topProducts.length === 0 ? (
              <Empty title="Koi sale data nahi" />
            ) : (
              <ul className="divide-y divide-os-line/70">
                {d.topProducts.map((p) => (
                  <li key={p.productId} className="flex items-center justify-between gap-2 px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-medium text-os-text">{p.name}</p>
                      <p className="text-[10.5px] text-os-muted">{p.qty} qty sold</p>
                    </div>
                    <span className="text-[12px] font-semibold text-os-text tabular-nums">{formatINR(p.revenue)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Payment split">
            {d.paymentSplit.length === 0 ? (
              <Empty title="Koi payment nahi" />
            ) : (
              <ul className="divide-y divide-os-line/70">
                {d.paymentSplit.map((m) => (
                  <li key={m.mode} className="flex items-center justify-between px-4 py-2.5 text-[12.5px]">
                    <span className="inline-flex items-center gap-2 text-os-secondary">
                      {m.mode === "cash" ? <IndianRupee className="h-3.5 w-3.5" /> : <Receipt className="h-3.5 w-3.5" />}
                      <span className="uppercase">{m.mode.replace("_", " ")}</span>
                    </span>
                    <span className="font-semibold text-os-text tabular-nums">{formatINR(m.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

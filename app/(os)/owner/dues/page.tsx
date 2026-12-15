import type { Metadata } from "next";
import Link from "next/link";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listDues } from "@/lib/os/billing";
import { formatDateIST, formatINR } from "@/lib/os/format";
import { daysOverdue, duesAgingBucket } from "@/lib/os/membership";
import { Empty, ModuleHeader, Panel, StatGrid, Table, Tag } from "@/components/os/owner/OwnerModule";

export const metadata: Metadata = { title: "Dues" };

export default async function DuesPage() {
  const user = await requirePermission("billing.collect");
  const rows = user.gymId && isDbConfigured() ? await listDues(user.gymId) : [];
  const pending = rows.filter((r) => r.status !== "paid");
  const total = pending.reduce((a, r) => a + Number(r.amount) - Number(r.paid), 0);
  const overdue = pending.filter((r) => daysOverdue(r.dueDate) > 0);
  const buckets = ["0-7", "8-15", "16-30", "30+"].map((label) => ({
    label,
    amount: pending
      .filter((r) => duesAgingBucket(daysOverdue(r.dueDate)) === label)
      .reduce((a, r) => a + Number(r.amount) - Number(r.paid), 0),
  }));

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <ModuleHeader
        title="Dues"
        desc="Pending fees, aging buckets and one-tap collection. Open the Billing page to collect payments."
        action={
          <Link href="/owner/billing" className="os-btn os-btn-primary os-btn-sm">
            Collect payment
          </Link>
        }
      />
      <StatGrid
        items={[
          { label: "Pending amount", value: formatINR(total), hint: `${pending.length} invoices` },
          { label: "Overdue", value: formatINR(overdue.reduce((a, r) => a + Number(r.amount) - Number(r.paid), 0)), hint: `${overdue.length} past due date` },
          ...buckets.slice(2).map((b) => ({ label: `${b.label} days`, value: formatINR(b.amount) })),
        ]}
      />
      <Panel title={`Aging buckets`}>
        <div className="grid gap-3 p-4 sm:grid-cols-4">
          {buckets.map((b) => (
            <div key={b.label} className="rounded-xl border border-os-line bg-os-raised px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-os-muted">{b.label} days</p>
              <p className="mt-1 text-[15px] font-semibold text-os-text tabular-nums">{formatINR(b.amount)}</p>
            </div>
          ))}
        </div>
      </Panel>
      <Panel title={`Pending dues (${pending.length})`}>
        {pending.length === 0 ? (
          <Empty title="No pending dues" hint="All invoices are clear. Create a new invoice from the Billing page." />
        ) : (
          <Table head={["Invoice", "Member", "Due date", "Amount", "Paid", "Balance", "Bucket", "Action"]}>
            {pending.map((r) => {
              const balance = Number(r.amount) - Number(r.paid);
              const days = daysOverdue(r.dueDate);
              return (
                <tr key={r.id}>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-os-text">{r.invoiceNo}</td>
                  <td className="px-4 py-2.5 text-os-text">
                    {r.memberName}
                    {r.phone && <span className="ml-2 text-[10px] text-os-muted">{r.phone}</span>}
                  </td>
                  <td className="px-4 py-2.5 text-os-secondary">{formatDateIST(r.dueDate)}</td>
                  <td className="px-4 py-2.5 text-os-secondary tabular-nums">{formatINR(Number(r.amount))}</td>
                  <td className="px-4 py-2.5 text-os-secondary tabular-nums">{formatINR(Number(r.paid))}</td>
                  <td className="px-4 py-2.5 font-semibold text-os-text tabular-nums">{formatINR(balance)}</td>
                  <td className="px-4 py-2.5">
                    <Tag tone={days > 30 ? "bad" : days > 0 ? "warn" : "neutral"}>
                      {days > 0 ? `${days}d overdue` : "on time"}
                    </Tag>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      <Link
                        href={`/owner/billing/invoices/${r.invoiceId}`}
                        className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[10px] font-semibold text-emerald-300 transition hover:bg-emerald-500/20"
                      >
                        Collect
                      </Link>
                      {r.phone && (
                        <a
                          href={`https://wa.me/91${r.phone.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(
                            `Hello ${r.memberName}, your gym fee of ${formatINR(balance)} is pending (Invoice ${r.invoiceNo}). Please pay at reception or online. Thank you!`
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-md border border-os-line px-2 py-1 text-[10px] font-semibold text-os-secondary transition hover:bg-os-raised"
                        >
                          WhatsApp
                        </a>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </Table>
        )}
      </Panel>
    </div>
  );
}

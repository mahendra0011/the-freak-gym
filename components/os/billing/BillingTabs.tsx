"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Banknote, FileText, Receipt, Undo2, Wallet } from "lucide-react";
import Link from "next/link";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogModalContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDateIST, formatDateTimeIST, formatINR } from "@/lib/os/format";
import { daysOverdue, duesAgingBucket } from "@/lib/os/membership";
import { collectPaymentAction } from "@/app/actions/billing";
import { refundAction } from "@/app/actions/ops";
import type { DueRow, InvoiceRow, PaymentRow } from "@/lib/os/billing";

const MODES = ["cash", "upi", "card", "netbanking", "cheque", "online"] as const;

const SELECT_CLASS =
  "flex h-10 w-full rounded-lg border border-input bg-secondary/60 px-3.5 py-2 text-sm text-foreground transition-colors focus:border-primary focus:bg-secondary focus-visible:outline-none";

const AGING_STYLE: Record<string, string> = {
  "0-7": "border-[#00e676]/25 bg-[#00e676]/10 text-[#7dffb8]",
  "8-15": "border-amber-400/25 bg-amber-400/10 text-amber-300",
  "16-30": "border-orange-400/25 bg-orange-400/10 text-orange-300",
  "30+": "border-[#ff4d4d]/25 bg-[#ff4d4d]/10 text-[#ff8a8a]",
};

function Empty({ icon: Icon, title, hint }: { icon: typeof Wallet; title: string; hint: string }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <Icon className="h-6 w-6 text-white/20" />
      <p className="mt-3 text-sm font-semibold text-white/55">{title}</p>
      <p className="mt-1 text-[11px] text-white/30">{hint}</p>
    </div>
  );
}

export default function BillingTabs({
  dues,
  payments,
  invoices,
  demo = false,
  isOwner = false,
}: {
  dues: DueRow[];
  payments: PaymentRow[];
  invoices: InvoiceRow[];
  demo?: boolean;
  isOwner?: boolean;
}) {
  const router = useRouter();
  const [collectFor, setCollectFor] = useState<DueRow | null>(null);
  const [refundFor, setRefundFor] = useState<InvoiceRow | null>(null);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState<string>("cash");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const openCollect = (row: DueRow) => {
    setCollectFor(row);
    setAmount(String(Math.max(0, Number(row.total) - Number(row.paid))));
    setMode("cash");
    setError(null);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectFor) return;
    setError(null);
    startTransition(async () => {
      const res = await collectPaymentAction({
        invoiceId: collectFor.invoiceId,
        amount: Number(amount),
        mode,
      });
      if (res.ok) {
        setCollectFor(null);
        router.refresh();
      } else {
        setError(res.error ?? "Payment could not be recorded");
      }
    });
  };

  return (
    <>
      <Tabs defaultValue="dues">
        <TabsList>
          <TabsTrigger value="dues">Dues ({dues.length})</TabsTrigger>
          <TabsTrigger value="payments">Payments</TabsTrigger>
          <TabsTrigger value="invoices">Invoices</TabsTrigger>
        </TabsList>

        {/* Dues */}
        <TabsContent value="dues" className="mt-4">
          <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0a0e13]">
            {dues.length === 0 ? (
              <Empty icon={Wallet} title="No pending dues" hint="All payments are up to date." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] md:min-w-[760px]">
                  <thead className="text-[10px] tracking-wide text-white/35 uppercase">
                    <tr className="border-b border-white/[0.05]">
                      <th className="px-4 py-2.5 font-medium">Member</th>
                      <th className="hidden px-4 py-2.5 font-medium md:table-cell">Invoice</th>
                      <th className="px-4 py-2.5 font-medium">Due</th>
                      <th className="hidden px-4 py-2.5 font-medium sm:table-cell">Due date</th>
                      <th className="px-4 py-2.5 font-medium">Aging</th>
                      <th className="px-4 py-2.5 font-medium" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {dues.map((row) => {
                      const overdue = daysOverdue(row.dueDate);
                      const bucket = duesAgingBucket(overdue);
                      const remaining = Math.max(0, Number(row.total) - Number(row.paid));
                      return (
                        <tr key={row.id} className="transition-colors hover:bg-white/[0.02]">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-white">{row.memberName}</p>
                            <p className="text-[10px] text-white/35">
                              {row.phone ? `+91 ${row.phone}` : "—"}
                            </p>
                          </td>
                          <td className="hidden px-4 py-3 text-white/50 md:table-cell">{row.invoiceNo}</td>
                          <td className="px-4 py-3 tabular-nums">
                            <span className="font-semibold text-white">{formatINR(remaining)}</span>
                            <span className="ml-1 text-[10px] text-white/30">
                              / {formatINR(Number(row.total))}
                            </span>
                          </td>
                          <td className="hidden px-4 py-3 text-white/45 tabular-nums sm:table-cell">
                            {formatDateIST(row.dueDate)}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-md border px-2 py-0.5 text-[10px] font-semibold ${AGING_STYLE[bucket]}`}
                            >
                              {overdue === 0 ? "Today" : `${overdue}d · ${bucket}`}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Button size="sm" onClick={() => openCollect(row)}>
                              <Banknote className="h-3.5 w-3.5" /> Collect
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </TabsContent>

        {/* Payments */}
        <TabsContent value="payments" className="mt-4">
          <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0a0e13]">
            {payments.length === 0 ? (
              <Empty icon={Banknote} title="No payments yet" hint="Entries will appear here as soon as you collect." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] md:min-w-[640px]">
                  <thead className="text-[10px] tracking-wide text-white/35 uppercase">
                    <tr className="border-b border-white/[0.05]">
                      <th className="px-4 py-2.5 font-medium">Member</th>
                      <th className="hidden px-4 py-2.5 font-medium md:table-cell">Invoice</th>
                      <th className="px-4 py-2.5 font-medium">Mode</th>
                      <th className="px-4 py-2.5 font-medium">Amount</th>
                      <th className="hidden px-4 py-2.5 font-medium sm:table-cell">Date</th>
                      <th className="px-4 py-2.5 font-medium text-right">Downloads</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {payments.map((p) => (
                      <tr key={p.id} className="transition-colors hover:bg-white/[0.02]">
                        <td className="px-4 py-3 font-medium text-white">{p.memberName}</td>
                        <td className="hidden px-4 py-3 text-white/45 md:table-cell">{p.invoiceNo ?? "Ad-hoc"}</td>
                        <td className="px-4 py-3">
                          <span className="rounded-md border border-white/10 px-2 py-0.5 text-[10px] text-white/55 uppercase">
                            {p.mode}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-semibold text-[#7dffb8] tabular-nums">
                          +{formatINR(Number(p.amount))}
                        </td>
                        <td className="hidden px-4 py-3 text-white/45 sm:table-cell">
                          {formatDateTimeIST(p.paidAt)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {!p.id.startsWith("demo-") && (
                              <a
                                href={`/api/v1/payments/${p.id}/receipt`}
                                className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[11px] font-semibold text-emerald-400 transition hover:bg-emerald-500/20"
                              >
                                <Receipt className="h-3 w-3" /> Receipt
                              </a>
                            )}
                            {p.invoiceId && (
                              <a
                                href={`/api/v1/invoices/${p.invoiceId}/pdf`}
                                className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] font-semibold text-[#7cc4ff] transition hover:bg-white/[0.08]"
                              >
                                <FileText className="h-3 w-3" /> Invoice
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </TabsContent>

        {/* Invoices */}
        <TabsContent value="invoices" className="mt-4">
          <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0a0e13]">
            {invoices.length === 0 ? (
              <Empty icon={FileText} title="No invoices yet" hint="Invoices are generated on admission or renewal." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[13px] md:min-w-[680px]">
                  <thead className="text-[10px] tracking-wide text-white/35 uppercase">
                    <tr className="border-b border-white/[0.05]">
                      <th className="px-4 py-2.5 font-medium">Invoice</th>
                      <th className="px-4 py-2.5 font-medium">Member</th>
                      <th className="px-4 py-2.5 font-medium">Total</th>
                      <th className="hidden px-4 py-2.5 font-medium sm:table-cell">Paid</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                      <th className="hidden px-4 py-2.5 font-medium lg:table-cell">Issued</th>
                      <th className="px-4 py-2.5 font-medium" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {invoices.map((inv) => (
                      <tr
                        key={inv.id}
                        onClick={() => {
                          window.location.href = `/owner/billing/invoices/${inv.id}`;
                        }}
                        className="cursor-pointer transition-colors hover:bg-white/[0.02]"
                      >
                        <td className="px-4 py-3 font-medium text-white">{inv.invoiceNo}</td>
                        <td className="px-4 py-3 text-white/50">{inv.memberName}</td>
                        <td className="px-4 py-3 text-white/70 tabular-nums">
                          {formatINR(Number(inv.total))}
                        </td>
                        <td className="hidden px-4 py-3 text-white/70 tabular-nums sm:table-cell">
                          {formatINR(Number(inv.paid))}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                              inv.status === "paid"
                                ? AGING_STYLE["0-7"]
                                : inv.status === "partially_paid"
                                  ? AGING_STYLE["8-15"]
                                  : "border-white/10 bg-white/[0.03] text-white/45"
                            }`}
                          >
                            {inv.status.replace("_", " ")}
                          </span>
                        </td>
                        <td className="hidden px-4 py-3 text-white/45 lg:table-cell">
                          {formatDateIST(inv.issuedAt.slice(0, 10))}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1.5">
                            <Link
                              href={`/owner/billing/invoices/${inv.id}`}
                              className="rounded-md border border-white/10 px-2.5 py-1 text-[11px] text-white/60 transition hover:border-[#0a8cff]/40 hover:text-white"
                            >
                              Invoice
                            </Link>
                            {isOwner && Number(inv.paid) > 0 && inv.status !== "void" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRefundFor(inv);
                                  setRefundAmount(String(inv.paid));
                                  setRefundReason("");
                                  setError(null);
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-[#ff4d4d]/30 px-2.5 py-1 text-[11px] text-[#ff8a8a] transition hover:bg-[#ff4d4d]/10"
                              >
                                <Undo2 className="h-3 w-3" /> Refund
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {demo && (
        <p className="mt-3 text-[10px] text-white/30">
          Demo data · connect DATABASE_URL to see real dues/payments.
        </p>
      )}

      {/* Collect payment */}
      <Dialog open={!!collectFor} onOpenChange={(open) => !open && setCollectFor(null)}>
        <DialogModalContent>
          <DialogTitle className="text-[19px] font-semibold tracking-[-0.02em]">
            Collect Payment
          </DialogTitle>
          {collectFor && (
            <p className="mt-1 text-xs text-white/40">
              {collectFor.memberName} · {collectFor.invoiceNo}
            </p>
          )}

          <form onSubmit={submit} className="mt-5 space-y-4">
            <div>
              <Label htmlFor="collect-amount">Amount (₹)</Label>
              <Input
                id="collect-amount"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0"
              />
            </div>

            <div>
              <Label htmlFor="collect-mode">Payment mode</Label>
              <select
                id="collect-mode"
                value={mode}
                onChange={(e) => setMode(e.target.value)}
                className={SELECT_CLASS}
              >
                {MODES.map((m) => (
                  <option key={m} value={m}>
                    {m.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>

            {error && (
              <p className="rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-xs text-[#ff8a8a]">
                {error}
              </p>
            )}

            <Button type="submit" disabled={pending} className="w-full" size="lg">
              {pending ? "Recording…" : "Record payment"}
            </Button>
          </form>
        </DialogModalContent>
      </Dialog>

      {/* Refund (owner only) */}
      <Dialog open={!!refundFor} onOpenChange={(open) => !open && setRefundFor(null)}>
        <DialogModalContent>
          <DialogTitle className="text-[19px] font-semibold tracking-[-0.02em]">Refund</DialogTitle>
          {refundFor && (
            <p className="mt-1 text-xs text-white/40">
              {refundFor.memberName} · {refundFor.invoiceNo} · Paid {formatINR(Number(refundFor.paid))}
            </p>
          )}
          <form
            className="mt-5 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!refundFor) return;
              setError(null);
              startTransition(async () => {
                const res = await refundAction({
                  invoiceId: refundFor.id,
                  amount: Number(refundAmount),
                  reason: refundReason || undefined,
                });
                if (res.ok) {
                  setRefundFor(null);
                  router.refresh();
                } else setError(res.error ?? "Refund failed");
              });
            }}
          >
            <div>
              <Label htmlFor="refund-amount">Refund amount (₹)</Label>
              <Input id="refund-amount" inputMode="decimal" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="refund-reason">Reason</Label>
              <Input id="refund-reason" value={refundReason} onChange={(e) => setRefundReason(e.target.value)} placeholder="Cancellation / duplicate payment…" />
            </div>
            {error && (
              <p className="rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-xs text-[#ff8a8a]">{error}</p>
            )}
            <Button type="submit" disabled={pending} className="w-full border border-[#ff4d4d]/40 bg-[#ff4d4d]/10 text-[#ff8a8a] hover:bg-[#ff4d4d]/20" size="lg">
              {pending ? "Processing…" : "Issue refund (credit note)"}
            </Button>
          </form>
        </DialogModalContent>
      </Dialog>
    </>
  );
}

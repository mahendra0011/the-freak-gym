"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { IndianRupee, MessageCircle, ShoppingCart, X } from "lucide-react";
import { collectPaymentAction } from "@/app/actions/store";
import type { SaleListRow } from "@/lib/os/store/pos";
import type { DueRow } from "@/lib/os/store/reports";
import { formatINR } from "@/lib/os/format";
import { Banner, Btn, Field, Modal, SectionCard, inputCls, money2, num, useRunner } from "./kit";

const PAY_MODES = ["cash", "upi", "card", "netbanking", "cheque", "online"] as const;
type PayMode = (typeof PAY_MODES)[number];

function dueTone(dueDate: string | null): "ok" | "warn" | "bad" {
  if (!dueDate) return "warn";
  const today = new Date().toISOString().slice(0, 10);
  if (dueDate >= today) return "ok";
  const days = Math.floor((new Date(today).getTime() - new Date(dueDate).getTime()) / 86400000);
  return days > 30 ? "bad" : "warn";
}

export default function PendingDuesBoard({
  bills,
  customers,
  canCollect,
}: {
  bills: SaleListRow[];
  customers: DueRow[];
  canCollect: boolean;
}) {
  const router = useRouter();
  const r = useRunner();
  const [q, setQ] = useState("");
  const [custFilter, setCustFilter] = useState<string>("");
  const [paySale, setPaySale] = useState<SaleListRow | null>(null);
  const [rows, setRows] = useState<{ mode: PayMode; amount: string; reference: string }[]>([
    { mode: "cash", amount: "", reference: "" },
  ]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return bills.filter((b) => {
      if (custFilter && b.customerName !== custFilter) return false;
      if (!term) return true;
      return (b.customerName ?? "").toLowerCase().includes(term) || b.invoiceNo.toLowerCase().includes(term);
    });
  }, [bills, q, custFilter]);

  function openPay(b: SaleListRow) {
    setPaySale(b);
    setRows([{ mode: "cash", amount: String(b.due), reference: "" }]);
    r.setError(null);
    r.setNote(null);
  }

  async function submitPay() {
    if (!paySale) return;
    const payments = rows
      .filter((p) => num(p.amount, 0) > 0)
      .map((p) => ({ mode: p.mode, amount: num(p.amount, 0), reference: p.reference.trim() || null }));
    if (payments.length === 0) return r.setError("Amount daalo");
    const total = Math.round(payments.reduce((s, p) => s + p.amount, 0) * 100) / 100;
    if (total > paySale.due + 0.01) return r.setError(`Due (${money2(paySale.due)}) se zyada amount nahi le sakte`);
    const res = await r.run(() => collectPaymentAction(paySale.id, payments), { success: "Payment collect ho gaya", refresh: false });
    if (res) {
      setPaySale(null);
      router.refresh();
    }
  }

  const totalDue = bills.reduce((s, b) => s + b.due, 0);

  return (
    <div className="space-y-4">
      <Banner error={r.error} note={r.note} />

      <div className="flex flex-wrap items-end gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Customer ya invoice search" className="os-input w-64" />
        <select value={custFilter} onChange={(e) => setCustFilter(e.target.value)} className="os-select w-56">
          <option value="">All customers ({customers.length})</option>
          {customers.map((c) => (
            <option key={c.customerId} value={c.name}>
              {c.name} · {money2(c.due)}
            </option>
          ))}
        </select>
        <span className="ml-auto text-[12px] text-os-muted">
          {filtered.length} bills · <span className="font-semibold text-os-text tabular-nums">{formatINR(filtered.reduce((s, b) => s + b.due, 0))}</span> pending
        </span>
      </div>

      <SectionCard title="Customer-wise ageing" desc="Kitna udhaar kitne din purana hai — recovery ke liye priority tay karo.">
        {customers.length === 0 ? (
          <p className="px-4 py-8 text-center text-[12px] text-os-muted">Koi pending due nahi 🎉</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[12px]">
              <thead>
                <tr className="border-b border-os-line text-[10px] tracking-[0.14em] text-os-muted uppercase">
                  <th className="px-4 py-2 font-semibold">Customer</th>
                  <th className="px-4 py-2 text-right font-semibold">Due</th>
                  <th className="px-4 py-2 text-right font-semibold">Current</th>
                  <th className="px-4 py-2 text-right font-semibold">1–30d</th>
                  <th className="px-4 py-2 text-right font-semibold">31–60d</th>
                  <th className="px-4 py-2 text-right font-semibold">60d+</th>
                  <th className="px-4 py-2 font-semibold">Oldest</th>
                  <th className="px-4 py-2 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-os-line/70">
                {customers.map((c) => (
                  <tr key={c.customerId} className="hover:bg-os-raised/50">
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-os-text">{c.name}</p>
                      <p className="text-[10.5px] text-os-muted">{c.phone ?? "No phone"} · {c.bills} bills{c.creditLimit > 0 ? ` · limit ${money2(c.creditLimit)}` : ""}</p>
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold tabular-nums text-os-warning">{money2(c.due)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{c.current ? money2(c.current) : "—"}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{c.d1_30 ? money2(c.d1_30) : "—"}</td>
                    <td className={`px-4 py-2.5 text-right tabular-nums ${c.d31_60 ? "font-semibold text-os-warning" : "text-os-secondary"}`}>{c.d31_60 ? money2(c.d31_60) : "—"}</td>
                    <td className={`px-4 py-2.5 text-right tabular-nums ${c.d60plus ? "font-semibold text-os-danger" : "text-os-secondary"}`}>{c.d60plus ? money2(c.d60plus) : "—"}</td>
                    <td className="px-4 py-2.5 text-[11px] text-os-muted tabular-nums">{c.oldestDueDate ?? "—"}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link href={`/owner/store/pos?customerId=${c.customerId}`} className="os-btn os-btn-secondary os-btn-sm" title="Customer ke liye naya bill banao">
                          <ShoppingCart className="h-3.5 w-3.5" /> New bill
                        </Link>
                        {c.phone && (
                          <a
                            href={`https://wa.me/${c.phone.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(`Hi ${c.name}, ${formatINR(c.due)} ka store payment pending hai. Please clear kar dijiye. Dhanyavaad!`)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="os-btn os-btn-ghost os-btn-sm"
                            title="WhatsApp reminder"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <button type="button" onClick={() => { setCustFilter(c.name); setQ(""); }} className="os-btn os-btn-ghost os-btn-sm">Bills</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <SectionCard title={`Pending bills (${money2(totalDue)})`}>
        {filtered.length === 0 ? (
          <p className="px-4 py-8 text-center text-[12px] text-os-muted">Koi pending bill nahi.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[12px]">
              <thead>
                <tr className="border-b border-os-line text-[10px] tracking-[0.14em] text-os-muted uppercase">
                  <th className="px-4 py-2 font-semibold">Invoice</th>
                  <th className="px-4 py-2 font-semibold">Customer</th>
                  <th className="px-4 py-2 text-right font-semibold">Total</th>
                  <th className="px-4 py-2 text-right font-semibold">Paid</th>
                  <th className="px-4 py-2 text-right font-semibold">Due</th>
                  <th className="px-4 py-2 font-semibold">Due date</th>
                  <th className="px-4 py-2 font-semibold"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-os-line/70">
                {filtered.map((b) => {
                  const tone = dueTone(b.dueDate);
                  return (
                    <tr key={b.id} className="hover:bg-os-raised/50">
                      <td className="px-4 py-2.5 font-semibold text-os-text">
                        <Link href={`/owner/store/sales/${b.id}`} className="hover:text-os-accent">{b.invoiceNo}</Link>
                      </td>
                      <td className="px-4 py-2.5 text-os-secondary">{b.customerName ?? "Walk-in"}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{money2(b.total)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-os-secondary">{money2(b.paid)}</td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums text-os-warning">{money2(b.due)}</td>
                      <td className="px-4 py-2.5 text-[11px] tabular-nums">
                        <span className={tone === "bad" ? "font-semibold text-os-danger" : tone === "warn" ? "font-semibold text-os-warning" : "text-os-secondary"}>
                          {b.dueDate ?? "—"}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {canCollect && (
                          <Btn variant="success" onClick={() => openPay(b)}>
                            <IndianRupee className="h-3.5 w-3.5" /> Collect
                          </Btn>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <Modal
        open={!!paySale}
        title={paySale ? `Collect payment — ${paySale.invoiceNo}` : ""}
        onClose={() => setPaySale(null)}
        footer={
          <>
            <Btn variant="secondary" size="md" onClick={() => setPaySale(null)}>Close</Btn>
            <Btn variant="success" size="md" disabled={r.busy} onClick={() => void submitPay()}>{r.busy ? "Saving…" : "Collect payment"}</Btn>
          </>
        }
      >
        {paySale && (
          <div className="space-y-3">
            <Banner error={r.error} note={r.note} />
            <p className="text-[11.5px] text-os-muted">
              Customer: <span className="font-semibold text-os-text">{paySale.customerName ?? "Walk-in"}</span> · Due:{" "}
              <span className="font-semibold text-os-warning">{money2(paySale.due)}</span>
            </p>
            {rows.map((p, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <select
                  value={p.mode}
                  onChange={(e) => setRows((prev) => prev.map((x, idx) => (idx === i ? { ...x, mode: e.target.value as PayMode } : x)))}
                  className="os-select w-28"
                >
                  {PAY_MODES.map((m) => (
                    <option key={m} value={m}>{m === "upi" ? "UPI" : m === "netbanking" ? "Netbanking" : m[0].toUpperCase() + m.slice(1)}</option>
                  ))}
                </select>
                <input value={p.amount} onChange={(e) => setRows((prev) => prev.map((x, idx) => (idx === i ? { ...x, amount: e.target.value } : x)))} inputMode="decimal" placeholder="Amount" className={inputCls} />
                <input value={p.reference} onChange={(e) => setRows((prev) => prev.map((x, idx) => (idx === i ? { ...x, reference: e.target.value } : x)))} placeholder="Ref (optional)" className="os-input w-32" />
                {rows.length > 1 && (
                  <button type="button" onClick={() => setRows((prev) => prev.filter((_, idx) => idx !== i))} className="px-1 text-os-danger"><X className="h-3.5 w-3.5" /></button>
                )}
              </div>
            ))}
            <button type="button" onClick={() => setRows((prev) => [...prev, { mode: "cash", amount: "", reference: "" }])} className="text-[11px] font-semibold text-os-accent hover:underline">
              + Split payment row
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
}

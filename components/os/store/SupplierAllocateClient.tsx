"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Split } from "lucide-react";
import { allocateSupplierPaymentAction } from "@/app/actions/store";
import type { SupplierPaymentRow } from "@/lib/os/store/purchases";
import { formatINR } from "@/lib/os/format";
import { Banner, Btn, Field, Modal, money2, num, useRunner } from "./kit";

export type OpenPurchase = { id: string; purchaseNo: string; purchaseDate: string; due: number };

/**
 * Unallocated supplier payments ko kisi bhi outstanding purchase bill ke against allocate karo.
 * Pehle FIFO se amounts pre-fill hote hain, phir manually edit kar sakte ho.
 */
export default function SupplierAllocateClient({
  payments,
  purchases,
}: {
  payments: SupplierPaymentRow[];
  purchases: OpenPurchase[];
}) {
  const router = useRouter();
  const r = useRunner();
  const [forPay, setForPay] = useState<SupplierPaymentRow | null>(null);
  const [rows, setRows] = useState<Record<string, string>>({});

  function open(p: SupplierPaymentRow) {
    let left = p.unallocatedAmount;
    const next: Record<string, string> = {};
    for (const pur of purchases) {
      if (left <= 0.005) break;
      const amt = Math.min(left, pur.due);
      if (amt > 0.005) {
        next[pur.id] = String(Math.round(amt * 100) / 100);
        left = Math.round((left - amt) * 100) / 100;
      }
    }
    setRows(next);
    r.setError(null);
    r.setNote(null);
    setForPay(p);
  }

  const allocated = Object.values(rows).reduce((s, v) => s + num(v, 0), 0);

  async function submit() {
    if (!forPay) return;
    const allocations = Object.entries(rows)
      .map(([purchaseId, v]) => ({ purchaseId, amount: Math.round(num(v, 0) * 100) / 100 }))
      .filter((a) => a.amount > 0);
    if (!allocations.length) return r.setError("Kam se kam ek allocation daalo");
    if (allocated > forPay.unallocatedAmount + 0.01) return r.setError(`Allocated ${money2(allocated)} unallocated ${money2(forPay.unallocatedAmount)} se zyada hai`);
    const res = await r.run(() => allocateSupplierPaymentAction(forPay.id, allocations), {
      success: "Payment allocate ho gayi",
      onOk: () => {
        setForPay(null);
        setRows({});
      },
    });
    if (res !== null) router.refresh();
  }

  if (payments.length === 0) {
    return <p className="px-4 py-8 text-center text-[12px] text-os-muted">Koi supplier payment nahi.</p>;
  }

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-[12px]">
          <thead>
            <tr className="border-b border-os-line text-[10px] tracking-[0.14em] text-os-muted uppercase">
              <th className="px-4 py-2 font-semibold">Payment no</th>
              <th className="px-4 py-2 font-semibold">Date</th>
              <th className="px-4 py-2 font-semibold">Mode</th>
              <th className="px-4 py-2 font-semibold">Reference</th>
              <th className="px-4 py-2 text-right font-semibold">Amount</th>
              <th className="px-4 py-2 text-right font-semibold">Unallocated</th>
              <th className="px-4 py-2 text-right font-semibold">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-os-line/70">
            {payments.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-2.5 font-medium text-os-text">{p.paymentNo}</td>
                <td className="px-4 py-2.5 text-[11.5px] text-os-muted tabular-nums">{p.paidOn}</td>
                <td className="px-4 py-2.5 text-[11px] text-os-secondary uppercase">{p.mode}</td>
                <td className="px-4 py-2.5 text-[11px] text-os-muted">{p.reference ?? "—"}</td>
                <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-os-text">{money2(p.amount)}</td>
                <td className={`px-4 py-2.5 text-right tabular-nums ${p.unallocatedAmount > 0.005 ? "font-semibold text-os-warning" : "text-os-muted"}`}>
                  {p.unallocatedAmount > 0.005 ? money2(p.unallocatedAmount) : "—"}
                </td>
                <td className="px-4 py-2.5 text-right">
                  {p.unallocatedAmount > 0.005 ? (
                    <Btn variant="secondary" title="Allocate to a purchase bill" onClick={() => open(p)}>
                      <Split className="h-3.5 w-3.5" /> Allocate
                    </Btn>
                  ) : (
                    <span className="text-[10.5px] text-os-muted">Fully allocated</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal
        open={!!forPay}
        title={forPay ? `Allocate ${forPay.paymentNo} — ${money2(forPay.unallocatedAmount)} available` : ""}
        onClose={() => setForPay(null)}
        wide
        footer={
          <>
            <Btn variant="secondary" size="md" onClick={() => setForPay(null)}>Close</Btn>
            <Btn variant="primary" size="md" disabled={r.busy} onClick={() => void submit()}>{r.busy ? "Saving…" : "Allocate"}</Btn>
          </>
        }
      >
        <div className="space-y-3">
          <Banner error={r.error} note={r.note} />
          {purchases.length === 0 ? (
            <p className="py-4 text-center text-[12px] text-os-muted">Is supplier ka koi outstanding purchase bill nahi hai.</p>
          ) : (
            <>
              <p className="text-[11.5px] text-os-muted">
                Allocated <span className="font-semibold text-os-text">{money2(allocated)}</span> / {money2(forPay?.unallocatedAmount ?? 0)}
              </p>
              <ul className="space-y-2">
                {purchases.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-os-line px-3 py-2">
                    <div>
                      <p className="text-[12.5px] font-semibold text-os-text">{p.purchaseNo}</p>
                      <p className="text-[10.5px] text-os-muted">{p.purchaseDate} · Due {formatINR(p.due)}</p>
                    </div>
                    <input
                      value={rows[p.id] ?? ""}
                      onChange={(e) => setRows((prev) => ({ ...prev, [p.id]: e.target.value }))}
                      inputMode="decimal"
                      placeholder="0"
                      className="os-input w-28"
                    />
                  </li>
                ))}
              </ul>
              <Field label="Tip">
                <p className="text-[11px] text-os-muted">
                  Khali chhodo to amount us bill par nahi jayega. Purane bills pehle bharna hai to amounts manually idhar-udhar shift karo.
                </p>
              </Field>
            </>
          )}
        </div>
      </Modal>
    </>
  );
}

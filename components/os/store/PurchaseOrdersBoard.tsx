"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ban, MessageCircle, Plus, Send, Truck } from "lucide-react";
import { createPurchaseOrderAction, setPurchaseOrderStatusAction } from "@/app/actions/store";
import type { PurchaseOrderRow } from "@/lib/os/store/purchases";
import { formatINR } from "@/lib/os/format";
import { Banner, Btn, Field, Modal, SectionCard, StatusTag, inputCls, money2, num, selectCls, todayInput, useRunner } from "./kit";

type ProdOpt = {
  id: string;
  name: string;
  sku: string | null;
  gstPercent: number;
  costPrice: number;
  hasVariants: boolean;
  variants: { id: string; name: string }[];
};

type PoLine = { key: string; productId: string; variantId: string; qty: string; rate: string; gstPercent: string };

let n = 0;

export default function PurchaseOrdersBoard({
  orders,
  suppliers,
  products,
}: {
  orders: PurchaseOrderRow[];
  suppliers: { id: string; name: string }[];
  products: ProdOpt[];
}) {
  const router = useRouter();
  const r = useRunner();
  const [open, setOpen] = useState(false);
  const [supplierId, setSupplierId] = useState("");
  const [expectedDate, setExpectedDate] = useState("");
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<PoLine[]>([{ key: `l${++n}`, productId: "", variantId: "", qty: "1", rate: "", gstPercent: "18" }]);

  const prodMap = new Map(products.map((p) => [p.id, p]));

  function upd(key: string, patch: Partial<PoLine>) {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }

  function pick(key: string, productId: string) {
    const p = prodMap.get(productId);
    upd(key, { productId, variantId: "", rate: p ? String(p.costPrice || "") : "", gstPercent: p ? String(p.gstPercent) : "18" });
  }

  const totalPreview = lines.reduce((s, l) => {
    const base = num(l.qty, 0) * num(l.rate, 0);
    return s + base * (1 + num(l.gstPercent, 0) / 100);
  }, 0);

  async function submit() {
    if (!supplierId) return r.setError("Supplier select karo");
    const items = lines
      .filter((l) => l.productId && num(l.qty, 0) > 0)
      .map((l) => ({ productId: l.productId, variantId: l.variantId || null, qty: num(l.qty, 0), rate: Math.max(0, num(l.rate, 0)), gstPercent: Math.max(0, num(l.gstPercent, 0)) }));
    if (items.length === 0) return r.setError("Kam se kam ek product + qty daalo");
    for (const it of items) {
      const p = prodMap.get(it.productId);
      if (p?.hasVariants && !it.variantId) return r.setError(`"${p.name}" ke liye variant select karo`);
    }
    await r.run(
      () =>
        createPurchaseOrderAction({
          supplierId,
          expectedDate: expectedDate || null,
          notes: notes.trim() || null,
          terms: null,
          items,
        }),
      {
        success: "Purchase order create ho gaya",
        onOk: () => {
          setOpen(false);
          setSupplierId("");
          setExpectedDate("");
          setNotes("");
          setLines([{ key: `l${++n}`, productId: "", variantId: "", qty: "1", rate: "", gstPercent: "18" }]);
        },
      }
    );
    router.refresh();
  }

  async function setStatus(id: string, status: "draft" | "sent" | "cancelled", msg: string) {
    await r.run(() => setPurchaseOrderStatusAction(id, status), { success: msg });
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <Banner error={r.error} note={r.note} />
      <div className="flex justify-end">
        <Btn variant="primary" size="md" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" /> New purchase order
        </Btn>
      </div>

      {orders.length === 0 ? (
        <SectionCard title="Purchase orders">
          <p className="px-4 py-10 text-center text-[12.5px] text-os-muted">
            Koi purchase order nahi. Stock khatam hone se pehle supplier ko PO bhejo, phir aane par receive karo.
          </p>
        </SectionCard>
      ) : (
        <div className="space-y-3">
          {orders.map((o) => {
            const receivable = o.status === "draft" || o.status === "sent" || o.status === "partially_received";
            return (
              <SectionCard
                key={o.id}
                title={`${o.poNo} · ${o.supplierName}`}
                desc={`Created ${new Date(o.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}${o.expectedDate ? ` · expected ${o.expectedDate}` : ""}${o.notes ? ` · ${o.notes}` : ""}`}
                action={
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusTag status={o.status} />
                    <button
                      type="button"
                      className="os-btn os-btn-secondary os-btn-sm"
                      title="PO WhatsApp par share karo"
                      onClick={() => {
                        const lines = o.items.map((i) => `- ${i.productName} x${i.qty} @ ₹${i.rate}`).join("\n");
                        const msg = `Purchase Order ${o.poNo}\nSupplier: ${o.supplierName}\n\n${lines}\n\nTotal: ₹${o.total}${o.expectedDate ? `\nExpected: ${o.expectedDate}` : ""}`;
                        window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank");
                      }}
                    >
                      <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                    </button>
                    <a
                      href={`/api/v1/store/purchase-orders/${o.id}/pdf`}
                      target="_blank"
                      rel="noreferrer"
                      className="os-btn os-btn-secondary os-btn-sm"
                    >
                      PDF
                    </a>
                    {o.status === "draft" && (
                      <Btn variant="secondary" disabled={r.busy} onClick={() => void setStatus(o.id, "sent", "PO sent mark ho gaya")}>
                        <Send className="h-3.5 w-3.5" /> Mark sent
                      </Btn>
                    )}
                    {receivable && (
                      <Link href={`/owner/store/purchases/new?poId=${o.id}`} className="os-btn os-btn-primary os-btn-sm">
                        <Truck className="h-3.5 w-3.5" /> Receive
                      </Link>
                    )}
                    {(o.status === "draft" || o.status === "sent") && (
                      <Btn variant="ghost" disabled={r.busy} onClick={() => { if (confirm(`PO ${o.poNo} cancel karna hai?`)) void setStatus(o.id, "cancelled", "PO cancel ho gaya"); }}>
                        <Ban className="h-3.5 w-3.5 text-os-danger" />
                      </Btn>
                    )}
                  </div>
                }
              >
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-[12px]">
                    <thead>
                      <tr className="border-b border-os-line text-[10px] tracking-[0.12em] text-os-muted uppercase">
                        <th className="px-4 py-2 font-semibold">Product</th>
                        <th className="px-4 py-2 text-right font-semibold">Qty</th>
                        <th className="px-4 py-2 text-right font-semibold">Received</th>
                        <th className="px-4 py-2 text-right font-semibold">Rate</th>
                        <th className="px-4 py-2 text-right font-semibold">GST</th>
                        <th className="px-4 py-2 text-right font-semibold">Line total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-os-line/60">
                      {o.items.map((i) => (
                        <tr key={i.id}>
                          <td className="px-4 py-2 font-medium text-os-text">{i.productName}</td>
                          <td className="px-4 py-2 text-right tabular-nums text-os-secondary">{i.qty}</td>
                          <td className={`px-4 py-2 text-right tabular-nums ${i.receivedQty >= i.qty ? "font-semibold text-os-success" : i.receivedQty > 0 ? "text-os-warning" : "text-os-muted"}`}>
                            {i.receivedQty}
                          </td>
                          <td className="px-4 py-2 text-right tabular-nums text-os-secondary">{money2(i.rate)}</td>
                          <td className="px-4 py-2 text-right tabular-nums text-os-secondary">{i.gstPercent}%</td>
                          <td className="px-4 py-2 text-right font-semibold tabular-nums text-os-text">{money2(i.qty * i.rate * (1 + i.gstPercent / 100))}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t border-os-line">
                        <td colSpan={5} className="px-4 py-2 text-right text-[11px] font-semibold tracking-wide text-os-muted uppercase">PO total</td>
                        <td className="px-4 py-2 text-right font-bold tabular-nums text-os-text">{formatINR(o.total)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </SectionCard>
            );
          })}
        </div>
      )}

      <Modal
        open={open}
        title="New purchase order"
        onClose={() => setOpen(false)}
        wide
        footer={
          <>
            <Btn variant="secondary" size="md" onClick={() => setOpen(false)}>Cancel</Btn>
            <Btn variant="primary" size="md" disabled={r.busy} onClick={() => void submit()}>{r.busy ? "Saving…" : `Create PO — ${money2(totalPreview)}`}</Btn>
          </>
        }
      >
        <div className="space-y-3">
          <Banner error={r.error} note={r.note} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Supplier *">
              <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={selectCls}>
                <option value="">Select supplier</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Expected delivery">
              <input type="date" value={expectedDate} min={todayInput()} onChange={(e) => setExpectedDate(e.target.value)} className={inputCls} />
            </Field>
            <Field label="Notes">
              <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" className={inputCls} />
            </Field>
          </div>
          <div className="space-y-2">
            {lines.map((l) => {
              const p = prodMap.get(l.productId);
              return (
                <div key={l.key} className="rounded-xl border border-os-line p-2.5">
                  <div className="grid gap-2 sm:grid-cols-12">
                    <div className="sm:col-span-4">
                      <Field label="Product">
                        <select value={l.productId} onChange={(e) => pick(l.key, e.target.value)} className={selectCls}>
                          <option value="">Select product</option>
                          {products.map((x) => (
                            <option key={x.id} value={x.id}>{x.name}{x.sku ? ` (${x.sku})` : ""}</option>
                          ))}
                        </select>
                      </Field>
                    </div>
                    <div className="sm:col-span-3">
                      <Field label="Variant">
                        <select value={l.variantId} disabled={!p?.hasVariants} onChange={(e) => upd(l.key, { variantId: e.target.value })} className={selectCls}>
                          <option value="">{p?.hasVariants ? "Select variant" : "—"}</option>
                          {p?.variants.map((v) => (
                            <option key={v.id} value={v.id}>{v.name}</option>
                          ))}
                        </select>
                      </Field>
                    </div>
                    <div className="sm:col-span-2">
                      <Field label="Qty">
                        <input value={l.qty} onChange={(e) => upd(l.key, { qty: e.target.value })} inputMode="decimal" className={inputCls} />
                      </Field>
                    </div>
                    <div className="sm:col-span-2">
                      <Field label="Rate (₹)">
                        <input value={l.rate} onChange={(e) => upd(l.key, { rate: e.target.value })} inputMode="decimal" className={inputCls} />
                      </Field>
                    </div>
                    <div className="sm:col-span-1">
                      <Field label="GST%">
                        <select value={l.gstPercent} onChange={(e) => upd(l.key, { gstPercent: e.target.value })} className="os-select w-full">
                          {["0", "5", "12", "18", "28"].map((g) => (
                            <option key={g} value={g}>{g}</option>
                          ))}
                        </select>
                      </Field>
                    </div>
                  </div>
                  {lines.length > 1 && (
                    <div className="mt-1.5 flex justify-end">
                      <button type="button" onClick={() => setLines((prev) => prev.filter((x) => x.key !== l.key))} className="text-[11px] font-semibold text-os-danger hover:underline">Remove</button>
                    </div>
                  )}
                </div>
              );
            })}
            <Btn variant="ghost" onClick={() => setLines((prev) => [...prev, { key: `l${++n}`, productId: "", variantId: "", qty: "1", rate: "", gstPercent: "18" }])}>
              <Plus className="h-3.5 w-3.5" /> Add line
            </Btn>
          </div>
        </div>
      </Modal>
    </div>
  );
}

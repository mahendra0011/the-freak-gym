"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, X } from "lucide-react";
import { createPurchaseAction } from "@/app/actions/store";
import type { PurchaseInput } from "@/lib/os/store/purchases";
import { formatINR } from "@/lib/os/format";
import { Banner, Btn, Field, SectionCard, inputCls, money2, num, selectCls, todayInput, useRunner } from "./kit";

export type PurchaseProductOption = {
  id: string;
  name: string;
  sku: string | null;
  unit: string;
  gstPercent: number;
  mrp: number;
  sellingPrice: number;
  costPrice: number;
  hasVariants: boolean;
  variants: { id: string; name: string; mrp: number; price: number; costPrice: number }[];
};

export type PurchaseSupplierOption = {
  id: string;
  name: string;
  gstin: string | null;
  stateCode: string | null;
  paymentTermsDays: number;
  due: number;
};

export type InitialPo = {
  id: string;
  poNo: string;
  supplierId: string;
  notes: string | null;
  items: { productId: string; variantId: string | null; qty: number; rate: number; gstPercent: number }[];
};

type ItemRow = {
  key: string;
  productId: string;
  variantId: string;
  qty: string;
  freeQty: string;
  rate: string;
  gstPercent: string;
  discountAmount: string;
  mrp: string;
  sellingPrice: string;
  batchNo: string;
  expiryDate: string;
};

const PAY_MODES = ["cash", "upi", "card", "netbanking", "cheque", "online"] as const;
type PayMode = (typeof PAY_MODES)[number];

let seq = 0;
const nk = () => `it-${++seq}`;

export default function PurchaseForm({
  suppliers,
  products,
  taxEnabled,
  stateCode,
  initialPo,
  initialProductId,
}: {
  suppliers: PurchaseSupplierOption[];
  products: PurchaseProductOption[];
  taxEnabled: boolean;
  stateCode: string;
  initialPo: InitialPo | null;
  initialProductId?: string | null;
}) {
  const router = useRouter();
  const r = useRunner();
  const prodMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const [supplierId, setSupplierId] = useState(initialPo?.supplierId ?? "");
  const [invoiceNo, setInvoiceNo] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(todayInput());
  const [purchaseDate, setPurchaseDate] = useState(todayInput());
  const [discount, setDiscount] = useState("");
  const [otherCharges, setOtherCharges] = useState("");
  const [notes, setNotes] = useState(initialPo?.notes ?? "");
  const [rows, setRows] = useState<ItemRow[]>(() => {
    if (initialPo && initialPo.items.length) {
      return initialPo.items.map((i) => {
        const p = prodMap.get(i.productId);
        const v = i.variantId ? p?.variants.find((x) => x.id === i.variantId) : null;
        return {
          key: nk(),
          productId: i.productId,
          variantId: i.variantId ?? "",
          qty: String(i.qty),
          freeQty: "0",
          rate: String(i.rate || v?.costPrice || p?.costPrice || 0),
          gstPercent: String(i.gstPercent ?? p?.gstPercent ?? 0),
          discountAmount: "0",
          mrp: String(v?.mrp ?? p?.mrp ?? 0),
          sellingPrice: String(v?.price ?? p?.sellingPrice ?? 0),
          batchNo: "",
          expiryDate: "",
        };
      });
    }
    const pre = initialProductId ? prodMap.get(initialProductId) : null;
    if (pre) {
      return [{
        key: nk(),
        productId: pre.id,
        variantId: "",
        qty: "1",
        freeQty: "0",
        rate: String(pre.costPrice || ""),
        gstPercent: String(taxEnabled ? pre.gstPercent : 0),
        discountAmount: "0",
        mrp: String(pre.mrp || 0),
        sellingPrice: String(pre.sellingPrice || pre.mrp || 0),
        batchNo: "",
        expiryDate: "",
      }];
    }
    return [{ key: nk(), productId: "", variantId: "", qty: "1", freeQty: "0", rate: "", gstPercent: "18", discountAmount: "0", mrp: "", sellingPrice: "", batchNo: "", expiryDate: "" }];
  });
  const [payRows, setPayRows] = useState<{ mode: PayMode; amount: string; reference: string }[]>([]);

  const supplier = suppliers.find((s) => s.id === supplierId) ?? null;
  const interState = Boolean(supplier?.stateCode && stateCode && supplier.stateCode !== stateCode);

  function upd(key: string, patch: Partial<ItemRow>) {
    setRows((prev) => prev.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  }

  function pickProduct(key: string, productId: string) {
    const p = prodMap.get(productId);
    if (!p) {
      upd(key, { productId, variantId: "" });
      return;
    }
    upd(key, {
      productId,
      variantId: "",
      rate: String(p.costPrice || ""),
      gstPercent: String(taxEnabled ? p.gstPercent : 0),
      mrp: String(p.mrp || 0),
      sellingPrice: String(p.sellingPrice || p.mrp || 0),
    });
  }

  function addRow() {
    setRows((prev) => [...prev, { key: nk(), productId: "", variantId: "", qty: "1", freeQty: "0", rate: "", gstPercent: "18", discountAmount: "0", mrp: "", sellingPrice: "", batchNo: "", expiryDate: "" }]);
  }

  const totals = useMemo(() => {
    let subtotal = 0;
    let taxTotal = 0;
    for (const row of rows) {
      const qty = num(row.qty, 0);
      const rate = num(row.rate, 0);
      const lineGross = qty * rate;
      const lineTaxable = Math.max(0, lineGross - Math.max(0, num(row.discountAmount, 0)));
      const gst = taxEnabled ? Math.max(0, num(row.gstPercent, 0)) : 0;
      subtotal += lineGross;
      taxTotal += lineTaxable * (gst / 100);
    }
    const billDisc = Math.max(0, num(discount, 0));
    const charges = Math.max(0, num(otherCharges, 0));
    const raw = subtotal - billDisc + taxTotal + charges;
    const total = Math.round(raw);
    return { subtotal, taxTotal, billDisc, charges, raw, total, roundOff: Math.round((total - raw) * 100) / 100 };
  }, [rows, discount, otherCharges, taxEnabled]);

  async function submit() {
    if (!supplierId) return r.setError("Supplier select karo");
    const items = rows
      .filter((x) => x.productId && num(x.qty, 0) > 0)
      .map((x) => ({
        productId: x.productId,
        variantId: x.variantId || null,
        qty: num(x.qty, 0),
        freeQty: Math.max(0, num(x.freeQty, 0)),
        rate: Math.max(0, num(x.rate, 0)),
        gstPercent: taxEnabled ? Math.max(0, num(x.gstPercent, 0)) : 0,
        discountAmount: Math.max(0, num(x.discountAmount, 0)),
        mrp: x.mrp.trim() === "" ? null : num(x.mrp, 0),
        sellingPrice: x.sellingPrice.trim() === "" ? null : num(x.sellingPrice, 0),
        batchNo: x.batchNo.trim() || null,
        expiryDate: x.expiryDate || null,
      }));
    if (items.length === 0) return r.setError("Kam se kam ek product + qty daalo");
    for (const it of items) {
      const p = prodMap.get(it.productId);
      if (p?.hasVariants && !it.variantId) return r.setError(`"${p.name}" ke liye variant select karo`);
    }
    const payments = payRows
      .filter((p) => num(p.amount, 0) > 0)
      .map((p) => ({ mode: p.mode, amount: num(p.amount, 0), reference: p.reference.trim() || null }));
    const paid = payments.reduce((s, p) => s + p.amount, 0);
    if (paid > totals.total + 0.01) return r.setError("Payment total bill se zyada hai");
    const payload: PurchaseInput = {
      supplierId,
      supplierInvoiceNo: invoiceNo.trim() || null,
      supplierInvoiceDate: invoiceDate || null,
      purchaseDate: purchaseDate || undefined,
      purchaseOrderId: initialPo?.id ?? null,
      items,
      discount: Math.max(0, num(discount, 0)),
      otherCharges: Math.max(0, num(otherCharges, 0)),
      payments,
      notes: notes.trim() || null,
    };
    await r.run(() => createPurchaseAction(payload), {
      success: "Purchase save ho gaya — stock aur batches add ho gaye",
      refresh: false,
      onOk: (d) => router.push(`/owner/store/purchases/${d.id}`),
    });
  }

  const paySum = payRows.reduce((s, p) => s + num(p.amount, 0), 0);
  const duePreview = Math.max(0, Math.round((totals.total - paySum) * 100) / 100);

  return (
    <div className="space-y-4">
      <Banner error={r.error} note={r.note} />

      {initialPo && (
        <div className="rounded-xl border border-os-accent/30 bg-os-accent-soft px-3 py-2 text-[12px] font-medium text-os-accent">
          PO {initialPo.poNo} ke against receive kar rahe ho — items pre-filled hain. Receive hone par PO status auto-update hoga.
        </div>
      )}

      <SectionCard title="Purchase details">
        <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Supplier *" className="sm:col-span-2">
            <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={selectCls}>
              <option value="">Select supplier</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}{s.due > 0 ? ` · due ${formatINR(s.due)}` : ""}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Purchase date">
            <input type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Supplier invoice no.">
            <input value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} placeholder="e.g. INV-2291" className={inputCls} />
          </Field>
          <Field label="Supplier invoice date">
            <input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} className={inputCls} />
          </Field>
          <Field label="Notes" className="sm:col-span-2 lg:col-span-3">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" className={inputCls} />
          </Field>
        </div>
        {supplier && (
          <p className="px-4 pb-3 text-[11px] text-os-muted">
            {supplier.gstin ? `GSTIN ${supplier.gstin}` : "GSTIN nahi hai"} · payment terms {supplier.paymentTermsDays} days
            {interState ? " · Inter-state supply (IGST)" : " · Intra-state (CGST+SGST)"}
          </p>
        )}
      </SectionCard>

      <SectionCard
        title="Items"
        desc="Landed cost = rate − item discount + GST share. Batch no. aur expiry daalne se FEFO expiry tracking kaam karega."
        action={
          <Btn variant="secondary" onClick={addRow}>
            <Plus className="h-3.5 w-3.5" /> Add item
          </Btn>
        }
      >
        <div className="space-y-3 p-4">
          {rows.map((row, idx) => {
            const p = prodMap.get(row.productId);
            const v = row.variantId ? p?.variants.find((x) => x.id === row.variantId) : null;
            const qty = num(row.qty, 0);
            const rate = num(row.rate, 0);
            const disc = num(row.discountAmount, 0);
            const gst = taxEnabled ? num(row.gstPercent, 0) : 0;
            const lineTotal = Math.max(0, qty * rate - disc) * (1 + gst / 100);
            return (
              <div key={row.key} className="rounded-xl border border-os-line p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[10.5px] font-semibold tracking-wide text-os-muted uppercase">Item {idx + 1}</span>
                  {rows.length > 1 && (
                    <button type="button" onClick={() => setRows((prev) => prev.filter((x) => x.key !== row.key))} className="rounded-md p-1 text-os-danger hover:bg-os-danger-soft">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
                  <Field label="Product *" className="lg:col-span-2">
                    <select value={row.productId} onChange={(e) => pickProduct(row.key, e.target.value)} className={selectCls}>
                      <option value="">Select product</option>
                      {products.map((x) => (
                        <option key={x.id} value={x.id}>{x.name}{x.sku ? ` (${x.sku})` : ""}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Variant">
                    <select
                      value={row.variantId}
                      disabled={!p?.hasVariants}
                      onChange={(e) => {
                        const vv = p?.variants.find((x) => x.id === e.target.value);
                        upd(row.key, {
                          variantId: e.target.value,
                          ...(vv ? { mrp: String(vv.mrp), sellingPrice: String(vv.price || vv.mrp), rate: row.rate || String(vv.costPrice || "") } : {}),
                        });
                      }}
                      className={selectCls}
                    >
                      <option value="">{p?.hasVariants ? "Select variant" : "—"}</option>
                      {p?.variants.map((x) => (
                        <option key={x.id} value={x.id}>{x.name}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Qty *">
                    <input value={row.qty} onChange={(e) => upd(row.key, { qty: e.target.value })} inputMode="decimal" className={inputCls} />
                  </Field>
                  <Field label="Free qty">
                    <input value={row.freeQty} onChange={(e) => upd(row.key, { freeQty: e.target.value })} inputMode="decimal" className={inputCls} />
                  </Field>
                  <Field label="Rate (₹) *">
                    <input value={row.rate} onChange={(e) => upd(row.key, { rate: e.target.value })} inputMode="decimal" className={inputCls} />
                  </Field>
                  <Field label="Item discount (₹)">
                    <input value={row.discountAmount} onChange={(e) => upd(row.key, { discountAmount: e.target.value })} inputMode="decimal" className={inputCls} />
                  </Field>
                  <Field label="GST %">
                    <select value={row.gstPercent} onChange={(e) => upd(row.key, { gstPercent: e.target.value })} disabled={!taxEnabled} className={selectCls}>
                      {["0", "5", "12", "18", "28"].map((g) => (
                        <option key={g} value={g}>{g}%</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="MRP (₹)">
                    <input value={row.mrp} onChange={(e) => upd(row.key, { mrp: e.target.value })} inputMode="decimal" className={inputCls} />
                  </Field>
                  <Field label="Selling price (₹)">
                    <input value={row.sellingPrice} onChange={(e) => upd(row.key, { sellingPrice: e.target.value })} inputMode="decimal" className={inputCls} />
                  </Field>
                  <Field label="Batch no.">
                    <input value={row.batchNo} onChange={(e) => upd(row.key, { batchNo: e.target.value })} placeholder="Optional" className={inputCls} />
                  </Field>
                  <Field label="Expiry date">
                    <input type="date" value={row.expiryDate} onChange={(e) => upd(row.key, { expiryDate: e.target.value })} className={inputCls} />
                  </Field>
                </div>
                <p className="mt-2 text-right text-[11.5px] text-os-muted">
                  Line total: <span className="font-semibold text-os-text tabular-nums">{money2(lineTotal)}</span>
                  {(v || p) && <span> · cost/unit ~ {money2(qty > 0 ? Math.max(0, qty * rate - disc) / qty : 0)}</span>}
                </p>
              </div>
            );
          })}
          <Btn variant="ghost" onClick={addRow}>
            <Plus className="h-3.5 w-3.5" /> Add another item
          </Btn>
        </div>
      </SectionCard>

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <SectionCard title="Payments (optional)" desc="Abhi kitna pay kar rahe ho — baaki supplier payable ban jayega. Baad mein Suppliers page se pay kar sakte ho.">
          <div className="space-y-2 p-4">
            {payRows.length === 0 && <p className="text-[11.5px] text-os-muted">Koi payment nahi — poora bill supplier payable (udhaar) hai.</p>}
            {payRows.map((p, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <select value={p.mode} onChange={(e) => setPayRows((prev) => prev.map((x, idx) => (idx === i ? { ...x, mode: e.target.value as PayMode } : x)))} className="os-select w-28">
                  {PAY_MODES.map((m) => (
                    <option key={m} value={m}>{m === "upi" ? "UPI" : m === "netbanking" ? "Netbanking" : m[0].toUpperCase() + m.slice(1)}</option>
                  ))}
                </select>
                <input value={p.amount} onChange={(e) => setPayRows((prev) => prev.map((x, idx) => (idx === i ? { ...x, amount: e.target.value } : x)))} inputMode="decimal" placeholder="Amount" className={inputCls} />
                <input value={p.reference} onChange={(e) => setPayRows((prev) => prev.map((x, idx) => (idx === i ? { ...x, reference: e.target.value } : x)))} placeholder="Ref (optional)" className="os-input w-32" />
                <button type="button" onClick={() => setPayRows((prev) => prev.filter((_, idx) => idx !== i))} className="px-1 text-os-danger"><X className="h-3.5 w-3.5" /></button>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <Btn variant="secondary" onClick={() => setPayRows((prev) => [...prev, { mode: "cash", amount: prev.length === 0 ? String(totals.total) : "", reference: "" }])}>
                <Plus className="h-3.5 w-3.5" /> Add payment
              </Btn>
              {payRows.length > 0 && (
                <Btn variant="ghost" onClick={() => setPayRows((prev) => prev.map((x, idx) => (idx === 0 ? { ...x, amount: String(totals.total) } : x)))}>
                  Pay full
                </Btn>
              )}
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Bill summary">
          <div className="space-y-2 p-4 text-[12.5px]">
            <SummaryRow label="Subtotal" value={money2(totals.subtotal)} />
            {totals.billDisc > 0 && <SummaryRow label="Bill discount" value={`− ${money2(totals.billDisc)}`} />}
            <SummaryRow label="GST" value={money2(totals.taxTotal)} />
            {totals.charges > 0 && <SummaryRow label="Other charges" value={money2(totals.charges)} />}
            {totals.roundOff !== 0 && <SummaryRow label="Round off" value={money2(totals.roundOff)} />}
            <div className="flex items-center justify-between border-t border-os-line pt-2 text-[16px] font-bold text-os-text">
              <span>Total</span>
              <span className="tabular-nums">{money2(totals.total)}</span>
            </div>
            <SummaryRow label="Paying now" value={money2(paySum)} />
            <div className={`flex items-center justify-between text-[13px] font-semibold ${duePreview > 0 ? "text-os-warning" : "text-os-success"}`}>
              <span>{duePreview > 0 ? "Supplier payable" : "Fully paid"}</span>
              <span className="tabular-nums">{money2(duePreview)}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <Field label="Bill discount (₹)">
                <input value={discount} onChange={(e) => setDiscount(e.target.value)} inputMode="decimal" placeholder="0" className={inputCls} />
              </Field>
              <Field label="Other charges (₹)" hint="Freight / labour">
                <input value={otherCharges} onChange={(e) => setOtherCharges(e.target.value)} inputMode="decimal" placeholder="0" className={inputCls} />
              </Field>
            </div>
          </div>
        </SectionCard>
      </div>

      <div className="flex flex-wrap gap-2">
        <Btn variant="primary" size="md" disabled={r.busy} onClick={() => void submit()}>
          {r.busy ? "Saving…" : `Save purchase — ${money2(totals.total)}`}
        </Btn>
        <Btn variant="secondary" size="md" onClick={() => router.push("/owner/store/purchases")}>Cancel</Btn>
      </div>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-os-secondary">
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Check, Plus, Trash2, X } from "lucide-react";
import {
  createAdjustmentAction,
  createStockCountAction,
  decideAdjustmentAction,
  decideStockCountAction,
} from "@/app/actions/store";
import type { AdjustmentRow, MovementRow, StockBatchRow, StockCountRow } from "@/lib/os/store/inventory";
import { formatDateTimeIST, formatINR } from "@/lib/os/format";
import { Banner, Btn, Field, Modal, SectionCard, StatusTag, inputCls, num, selectCls, useRunner } from "./kit";

export type InvProductOption = {
  id: string;
  name: string;
  sku: string | null;
  stock: number;
  unit: string;
  reorderLevel: number;
  hasVariants: boolean;
  variants: { id: string; name: string; stock: number }[];
};

type Tab = "stock" | "adjustments" | "counts" | "movements";

const REASONS: { value: "damaged" | "expired" | "lost" | "count_mismatch" | "sample" | "other"; label: string }[] = [
  { value: "damaged", label: "Damaged" },
  { value: "expired", label: "Expired" },
  { value: "lost", label: "Lost / Missing" },
  { value: "count_mismatch", label: "Count mismatch" },
  { value: "sample", label: "Sample / Free" },
  { value: "other", label: "Other" },
];

export default function InventoryBoard({
  products,
  batches,
  movements,
  adjustments,
  counts,
  canCost,
  canAdjust,
  canCount,
  largeAdjustmentQty,
}: {
  products: InvProductOption[];
  batches: StockBatchRow[];
  movements: MovementRow[];
  adjustments: AdjustmentRow[];
  counts: StockCountRow[];
  canCost: boolean;
  canAdjust: boolean;
  canCount: boolean;
  largeAdjustmentQty: number;
}) {
  const r = useRunner();
  const [tab, setTab] = useState<Tab>("stock");
  const [expDays, setExpDays] = useState(90);
  const [adjOpen, setAdjOpen] = useState(false);
  const [countOpen, setCountOpen] = useState(false);

  // adjustment form
  const [adjReason, setAdjReason] = useState<(typeof REASONS)[number]["value"]>("damaged");
  const [adjNote, setAdjNote] = useState("");
  const [adjItems, setAdjItems] = useState<{ key: string; productId: string; variantId: string; qtyChange: string; note: string }[]>([
    { key: "a1", productId: "", variantId: "", qtyChange: "", note: "" },
  ]);

  // count form
  const [countNote, setCountNote] = useState("");
  const [countItems, setCountItems] = useState<{ key: string; productId: string; variantId: string; countedQty: string }[]>([
    { key: "c1", productId: "", variantId: "", countedQty: "" },
  ]);

  const expiring = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const cutoff = new Date(Date.now() + expDays * 86400000).toISOString().slice(0, 10);
    return batches
      .filter((b) => b.qtyAvailable > 0 && b.expiryDate && b.expiryDate <= cutoff)
      .map((b) => ({
        ...b,
        expired: b.expiryDate! < today,
        daysLeft: Math.ceil((new Date(b.expiryDate!).getTime() - new Date(today).getTime()) / 86400000),
      }));
  }, [batches, expDays]);

  const pendingAdj = adjustments.filter((a) => a.status === "pending").length;
  const reviewCounts = counts.filter((c) => c.status === "review" || c.status === "counting").length;

  function getProduct(id: string) {
    return products.find((p) => p.id === id) ?? null;
  }

  async function submitAdjustment() {
    const items = adjItems
      .filter((i) => i.productId && num(i.qtyChange, 0) !== 0)
      .map((i) => ({
        productId: i.productId,
        variantId: i.variantId || null,
        qtyChange: num(i.qtyChange, 0),
        note: i.note.trim() || null,
      }));
    if (items.length === 0) return r.setError("Kam se kam ek item mein product + non-zero qty change daalo");
    for (const it of items) {
      const p = getProduct(it.productId);
      if (p?.hasVariants && !it.variantId) return r.setError(`"${p.name}" ke liye variant select karo`);
    }
    await r.run(
      () => createAdjustmentAction({ reason: adjReason, note: adjNote.trim() || null, items }),
      {
        success: "Adjustment save ho gaya",
        onOk: () => {
          setAdjOpen(false);
          setAdjItems([{ key: `a${Date.now()}`, productId: "", variantId: "", qtyChange: "", note: "" }]);
          setAdjNote("");
        },
      }
    );
  }

  async function submitCount() {
    const items = countItems
      .filter((i) => i.productId && i.countedQty.trim() !== "")
      .map((i) => ({ productId: i.productId, variantId: i.variantId || null, countedQty: Math.max(0, num(i.countedQty, 0)) }));
    if (items.length === 0) return r.setError("Kam se kam ek product ki counted quantity daalo");
    for (const it of items) {
      const p = getProduct(it.productId);
      if (p?.hasVariants && !it.variantId) return r.setError(`"${p.name}" ke liye variant select karo`);
    }
    await r.run(() => createStockCountAction({ note: countNote.trim() || null, items }), {
      success: "Stock count save ho gaya — review karke approve karo",
      onOk: () => {
        setCountOpen(false);
        setCountItems([{ key: `c${Date.now()}`, productId: "", variantId: "", countedQty: "" }]);
        setCountNote("");
      },
    });
  }

  const tabs: { id: Tab; label: string; badge?: number }[] = [
    { id: "stock", label: "Stock & Expiry", badge: expiring.length },
    { id: "adjustments", label: "Adjustments", badge: pendingAdj },
    { id: "counts", label: "Physical Counts", badge: reviewCounts },
    { id: "movements", label: "Movement Ledger" },
  ];

  return (
    <div className="space-y-4">
      <Banner error={r.error} note={r.note} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-semibold transition ${
                tab === t.id ? "border-os-accent/50 bg-os-accent-soft text-os-accent" : "border-os-line bg-os-surface text-os-secondary hover:bg-os-raised"
              }`}
            >
              {t.label}
              {t.badge ? <span className="rounded-full bg-os-warning/20 px-1.5 text-[10px] text-os-warning">{t.badge}</span> : null}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          {canCount && (
            <Btn variant="secondary" onClick={() => setCountOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> New stock count
            </Btn>
          )}
          {canAdjust && (
            <Btn variant="primary" onClick={() => setAdjOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> New adjustment
            </Btn>
          )}
        </div>
      </div>

      {tab === "stock" && (
        <>
          <SectionCard
            title="Expiring / expired batches (FEFO)"
            desc="Sale hamesha earliest expiry wale batch se pehle nikalti hai."
            action={
              <select value={expDays} onChange={(e) => setExpDays(num(e.target.value, 90))} className="os-select w-36">
                <option value={30}>Next 30 days</option>
                <option value={60}>Next 60 days</option>
                <option value={90}>Next 90 days</option>
                <option value={180}>Next 180 days</option>
                <option value={3650}>All with expiry</option>
              </select>
            }
          >
            {expiring.length === 0 ? (
              <p className="px-4 py-6 text-center text-[12px] text-os-muted">Is window mein koi batch expire nahi ho raha 👍</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-left text-[12px]">
                  <thead>
                    <tr className="border-b border-os-line text-[10px] tracking-[0.14em] text-os-muted uppercase">
                      <th className="px-4 py-2 font-semibold">Product</th>
                      <th className="px-4 py-2 font-semibold">Batch</th>
                      <th className="px-4 py-2 font-semibold">Expiry</th>
                      <th className="px-4 py-2 font-semibold">Qty available</th>
                      {canCost && <th className="px-4 py-2 font-semibold">Cost value</th>}
                      <th className="px-4 py-2 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-os-line/70">
                    {expiring.map((b) => (
                      <tr key={b.id}>
                        <td className="px-4 py-2.5 font-medium text-os-text">
                          {b.productName}
                          {b.variantName ? <span className="text-os-muted"> — {b.variantName}</span> : null}
                        </td>
                        <td className="px-4 py-2.5 text-os-secondary">{b.batchNo ?? "—"}</td>
                        <td className="px-4 py-2.5 tabular-nums text-os-secondary">{b.expiryDate}</td>
                        <td className="px-4 py-2.5 font-semibold tabular-nums text-os-text">{b.qtyAvailable}</td>
                        {canCost && <td className="px-4 py-2.5 tabular-nums text-os-secondary">{formatINR(b.qtyAvailable * b.costPrice)}</td>}
                        <td className="px-4 py-2.5">
                          {b.expired ? (
                            <StatusTag status="expired" />
                          ) : (
                            <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${b.daysLeft <= 30 ? "text-os-warning" : "text-os-muted"}`}>
                              <AlertTriangle className="h-3 w-3" /> {b.daysLeft}d left
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          <SectionCard title="All live batches" desc="Stock sirf purchase, opening stock, adjustment, sale/return se badalta hai.">
            {batches.length === 0 ? (
              <p className="px-4 py-6 text-center text-[12px] text-os-muted">Koi stock batch nahi — Purchase entry ya product opening stock se batch banega.</p>
            ) : (
              <div className="max-h-[420px] overflow-auto">
                <table className="w-full min-w-[620px] text-left text-[12px]">
                  <thead className="sticky top-0 bg-os-surface">
                    <tr className="border-b border-os-line text-[10px] tracking-[0.14em] text-os-muted uppercase">
                      <th className="px-4 py-2 font-semibold">Product</th>
                      <th className="px-4 py-2 font-semibold">Batch</th>
                      <th className="px-4 py-2 font-semibold">Expiry</th>
                      <th className="px-4 py-2 font-semibold">In</th>
                      <th className="px-4 py-2 font-semibold">Available</th>
                      {canCost && <th className="px-4 py-2 font-semibold">Unit cost</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-os-line/70">
                    {batches.map((b) => (
                      <tr key={b.id}>
                        <td className="px-4 py-2.5 font-medium text-os-text">
                          {b.productName}
                          {b.variantName ? <span className="text-os-muted"> — {b.variantName}</span> : null}
                        </td>
                        <td className="px-4 py-2.5 text-os-secondary">{b.batchNo ?? "—"}</td>
                        <td className="px-4 py-2.5 tabular-nums text-os-secondary">{b.expiryDate ?? "—"}</td>
                        <td className="px-4 py-2.5 tabular-nums text-os-muted">{b.qtyIn}</td>
                        <td className="px-4 py-2.5 font-semibold tabular-nums text-os-text">{b.qtyAvailable}</td>
                        {canCost && <td className="px-4 py-2.5 tabular-nums text-os-secondary">{formatINR(b.costPrice, { decimals: true })}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </>
      )}

      {tab === "adjustments" && (
        <SectionCard title="Stock adjustments" desc={`Large adjustment (> ${largeAdjustmentQty} qty) staff ke liye approval par jaata hai.`}>
          {adjustments.length === 0 ? (
            <p className="px-4 py-8 text-center text-[12px] text-os-muted">Koi adjustment nahi. Damage/expiry/loss yahan se record karo.</p>
          ) : (
            <ul className="divide-y divide-os-line/70">
              {adjustments.map((a) => (
                <li key={a.id} className="px-4 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-[12.5px] font-semibold text-os-text">
                        {a.adjustmentNo} <span className="ml-1 font-normal text-os-muted">· {a.reason.replace(/_/g, " ")}</span>
                      </p>
                      <p className="text-[10.5px] text-os-muted">
                        {formatDateTimeIST(a.createdAt)} · {a.itemCount} items · net qty {a.totalQty > 0 ? "+" : ""}{a.totalQty}
                        {a.note ? ` · ${a.note}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusTag status={a.status} />
                      {a.status === "pending" && canAdjust && (
                        <>
                          <Btn variant="success" disabled={r.busy} onClick={() => void r.run(() => decideAdjustmentAction(a.id, true), { success: "Adjustment approve ho gaya" })}>
                            <Check className="h-3.5 w-3.5" /> Approve
                          </Btn>
                          <Btn variant="danger" disabled={r.busy} onClick={() => void r.run(() => decideAdjustmentAction(a.id, false), { success: "Adjustment reject ho gaya" })}>
                            <X className="h-3.5 w-3.5" /> Reject
                          </Btn>
                        </>
                      )}
                    </div>
                  </div>
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {a.items.map((i) => (
                      <li key={i.id} className="rounded-lg border border-os-line bg-os-surface-inset/50 px-2 py-1 text-[11px] text-os-secondary">
                        {i.productName}: <span className={i.qtyChange < 0 ? "font-semibold text-os-danger" : "font-semibold text-os-success"}>{i.qtyChange > 0 ? "+" : ""}{i.qtyChange}</span>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      )}

      {tab === "counts" && (
        <SectionCard title="Physical stock counts" desc="Count save karo → review → approve karne par variance adjustment auto-ban jaata hai.">
          {counts.length === 0 ? (
            <p className="px-4 py-8 text-center text-[12px] text-os-muted">Koi stock count nahi. Mahine ke end mein physical count karo.</p>
          ) : (
            <ul className="divide-y divide-os-line/70">
              {counts.map((c) => {
                const diffCount = c.items.filter((i) => Math.abs(i.difference) > 1e-9).length;
                return (
                  <li key={c.id} className="px-4 py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-[12.5px] font-semibold text-os-text">{c.countNo}</p>
                        <p className="text-[10.5px] text-os-muted">
                          {formatDateTimeIST(c.createdAt)} · {c.items.length} items · {diffCount} variance{c.note ? ` · ${c.note}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusTag status={c.status} />
                        {(c.status === "review" || c.status === "counting") && canCount && (
                          <>
                            <Btn variant="success" disabled={r.busy} onClick={() => void r.run(() => decideStockCountAction(c.id, true), { success: "Count approve ho gaya — variance adjust ho gaya" })}>
                              <Check className="h-3.5 w-3.5" /> Approve
                            </Btn>
                            <Btn variant="danger" disabled={r.busy} onClick={() => void r.run(() => decideStockCountAction(c.id, false), { success: "Count cancel ho gaya" })}>
                              <X className="h-3.5 w-3.5" /> Cancel
                            </Btn>
                          </>
                        )}
                      </div>
                    </div>
                    {diffCount > 0 && (
                      <ul className="mt-2 flex flex-wrap gap-1.5">
                        {c.items.filter((i) => Math.abs(i.difference) > 1e-9).map((i) => (
                          <li key={i.id} className="rounded-lg border border-os-line bg-os-surface-inset/50 px-2 py-1 text-[11px] text-os-secondary">
                            {i.productName}: system {i.systemQty} → counted {i.countedQty ?? "—"} ({i.difference > 0 ? "+" : ""}{i.difference})
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCard>
      )}

      {tab === "movements" && (
        <SectionCard title="Stock movement ledger" desc="Append-only: opening, purchase, sale, returns, adjustment, count.">
          {movements.length === 0 ? (
            <p className="px-4 py-8 text-center text-[12px] text-os-muted">Koi movement nahi.</p>
          ) : (
            <div className="max-h-[520px] overflow-auto">
              <table className="w-full min-w-[680px] text-left text-[12px]">
                <thead className="sticky top-0 bg-os-surface">
                  <tr className="border-b border-os-line text-[10px] tracking-[0.14em] text-os-muted uppercase">
                    <th className="px-4 py-2 font-semibold">When</th>
                    <th className="px-4 py-2 font-semibold">Product</th>
                    <th className="px-4 py-2 font-semibold">Type</th>
                    <th className="px-4 py-2 font-semibold">In</th>
                    <th className="px-4 py-2 font-semibold">Out</th>
                    <th className="px-4 py-2 font-semibold">Balance</th>
                    <th className="px-4 py-2 font-semibold">Ref / Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-os-line/70">
                  {movements.map((m) => (
                    <tr key={m.id}>
                      <td className="px-4 py-2 text-[11px] whitespace-nowrap text-os-muted">{formatDateTimeIST(m.createdAt)}</td>
                      <td className="px-4 py-2 font-medium text-os-text">{m.productName}</td>
                      <td className="px-4 py-2 text-os-secondary">{m.type.replace(/_/g, " ")}</td>
                      <td className="px-4 py-2 tabular-nums text-os-success">{m.qtyIn > 0 ? `+${m.qtyIn}` : ""}</td>
                      <td className="px-4 py-2 tabular-nums text-os-danger">{m.qtyOut > 0 ? `−${m.qtyOut}` : ""}</td>
                      <td className="px-4 py-2 font-semibold tabular-nums text-os-text">{m.balanceAfter}</td>
                      <td className="px-4 py-2 text-[11px] text-os-muted">{m.note ?? m.referenceType ?? "—"}{m.reason ? ` · ${m.reason}` : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}

      {/* adjustment modal */}
      <Modal
        open={adjOpen}
        title="New stock adjustment"
        onClose={() => setAdjOpen(false)}
        wide
        footer={
          <>
            <Btn variant="secondary" size="md" onClick={() => setAdjOpen(false)}>Cancel</Btn>
            <Btn variant="primary" size="md" disabled={r.busy} onClick={() => void submitAdjustment()}>{r.busy ? "Saving…" : "Save adjustment"}</Btn>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Reason">
              <select value={adjReason} onChange={(e) => setAdjReason(e.target.value as typeof adjReason)} className={selectCls}>
                {REASONS.map((x) => (
                  <option key={x.value} value={x.value}>{x.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Note">
              <input value={adjNote} onChange={(e) => setAdjNote(e.target.value)} placeholder="Optional" className={inputCls} />
            </Field>
          </div>
          <p className="text-[11px] text-os-muted">Positive qty = stock add (e.g. found), negative qty = stock kam (e.g. −2 damaged).</p>
          {adjItems.map((it, idx) => {
            const p = getProduct(it.productId);
            return (
              <div key={it.key} className="rounded-xl border border-os-line p-3">
                <div className="grid gap-2 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <Field label="Product">
                      <select value={it.productId} onChange={(e) => setAdjItems((prev) => prev.map((x) => (x.key === it.key ? { ...x, productId: e.target.value, variantId: "" } : x)))} className={selectCls}>
                        <option value="">Select product</option>
                        {products.map((x) => (
                          <option key={x.id} value={x.id}>{x.name} (stock {x.stock})</option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  <div className="sm:col-span-3">
                    <Field label="Variant">
                      <select
                        value={it.variantId}
                        disabled={!p?.hasVariants}
                        onChange={(e) => setAdjItems((prev) => prev.map((x) => (x.key === it.key ? { ...x, variantId: e.target.value } : x)))}
                        className={selectCls}
                      >
                        <option value="">{p?.hasVariants ? "Select variant" : "—"}</option>
                        {p?.variants.map((v) => (
                          <option key={v.id} value={v.id}>{v.name} (stock {v.stock})</option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  <div className="sm:col-span-2">
                    <Field label="Qty change">
                      <input value={it.qtyChange} onChange={(e) => setAdjItems((prev) => prev.map((x) => (x.key === it.key ? { ...x, qtyChange: e.target.value } : x)))} inputMode="decimal" placeholder="e.g. -2" className={inputCls} />
                    </Field>
                  </div>
                  <div className="sm:col-span-2">
                    <Field label="Note">
                      <input value={it.note} onChange={(e) => setAdjItems((prev) => prev.map((x) => (x.key === it.key ? { ...x, note: e.target.value } : x)))} className={inputCls} />
                    </Field>
                  </div>
                </div>
                {adjItems.length > 1 && (
                  <div className="mt-2 flex justify-end">
                    <Btn variant="danger" onClick={() => setAdjItems((prev) => prev.filter((x) => x.key !== it.key))}>
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </Btn>
                  </div>
                )}
                {idx === adjItems.length - 1 && (
                  <div className="mt-2">
                    <Btn variant="ghost" onClick={() => setAdjItems((prev) => [...prev, { key: `a${Date.now()}${prev.length}`, productId: "", variantId: "", qtyChange: "", note: "" }])}>
                      <Plus className="h-3.5 w-3.5" /> Add another item
                    </Btn>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Modal>

      {/* count modal */}
      <Modal
        open={countOpen}
        title="New physical stock count"
        onClose={() => setCountOpen(false)}
        wide
        footer={
          <>
            <Btn variant="secondary" size="md" onClick={() => setCountOpen(false)}>Cancel</Btn>
            <Btn variant="primary" size="md" disabled={r.busy} onClick={() => void submitCount()}>{r.busy ? "Saving…" : "Save count"}</Btn>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Note">
            <input value={countNote} onChange={(e) => setCountNote(e.target.value)} placeholder="e.g. Month-end count — shelf A" className={inputCls} />
          </Field>
          <p className="text-[11px] text-os-muted">System qty auto-compare hogi; approve karne par difference ka adjustment ban jayega.</p>
          {countItems.map((it) => {
            const p = getProduct(it.productId);
            const sysQty = it.variantId && p ? p.variants.find((v) => v.id === it.variantId)?.stock ?? 0 : p?.stock ?? 0;
            return (
              <div key={it.key} className="rounded-xl border border-os-line p-3">
                <div className="grid gap-2 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <Field label="Product">
                      <select value={it.productId} onChange={(e) => setCountItems((prev) => prev.map((x) => (x.key === it.key ? { ...x, productId: e.target.value, variantId: "" } : x)))} className={selectCls}>
                        <option value="">Select product</option>
                        {products.map((x) => (
                          <option key={x.id} value={x.id}>{x.name}</option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  <div className="sm:col-span-3">
                    <Field label="Variant">
                      <select
                        value={it.variantId}
                        disabled={!p?.hasVariants}
                        onChange={(e) => setCountItems((prev) => prev.map((x) => (x.key === it.key ? { ...x, variantId: e.target.value } : x)))}
                        className={selectCls}
                      >
                        <option value="">{p?.hasVariants ? "Select variant" : "—"}</option>
                        {p?.variants.map((v) => (
                          <option key={v.id} value={v.id}>{v.name}</option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  <div className="sm:col-span-2">
                    <Field label="System qty">
                      <input value={it.productId ? String(sysQty) : ""} readOnly disabled className={inputCls} />
                    </Field>
                  </div>
                  <div className="sm:col-span-2">
                    <Field label="Counted qty">
                      <input value={it.countedQty} onChange={(e) => setCountItems((prev) => prev.map((x) => (x.key === it.key ? { ...x, countedQty: e.target.value } : x)))} inputMode="decimal" className={inputCls} />
                    </Field>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  {it.productId && it.countedQty.trim() !== "" ? (
                    <span className={`text-[11px] font-semibold ${num(it.countedQty, 0) - sysQty === 0 ? "text-os-muted" : "text-os-warning"}`}>
                      Difference: {num(it.countedQty, 0) - sysQty > 0 ? "+" : ""}{Math.round((num(it.countedQty, 0) - sysQty) * 1000) / 1000}
                    </span>
                  ) : (
                    <span />
                  )}
                  {countItems.length > 1 && (
                    <Btn variant="danger" onClick={() => setCountItems((prev) => prev.filter((x) => x.key !== it.key))}>
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </Btn>
                  )}
                </div>
              </div>
            );
          })}
          <Btn variant="ghost" onClick={() => setCountItems((prev) => [...prev, { key: `c${Date.now()}${prev.length}`, productId: "", variantId: "", countedQty: "" }])}>
            <Plus className="h-3.5 w-3.5" /> Add another product
          </Btn>
        </div>
      </Modal>
    </div>
  );
}

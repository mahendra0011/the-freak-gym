"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ban, Download, IndianRupee, Paperclip, RotateCcw, Upload } from "lucide-react";
import { cancelPurchaseAction, createPurchaseReturnAction, createSupplierPaymentAction } from "@/app/actions/store";
import type { PurchaseDetail } from "@/lib/os/store/purchases";
import { formatDateTimeIST } from "@/lib/os/format";
import { Banner, Btn, Field, Modal, StatusTag, inputCls, money2, num, selectCls, useRunner } from "./kit";

export default function PurchaseDetailClient({
  purchase,
  canCancel,
  canReturn,
}: {
  purchase: PurchaseDetail;
  canCancel: boolean;
  canReturn: boolean;
}) {
  const router = useRouter();
  const r = useRunner();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [returnOpen, setReturnOpen] = useState(false);
  const [lines, setLines] = useState<Record<string, string>>({});
  const [settlement, setSettlement] = useState<"adjust_payable" | "refund" | "credit_note">("adjust_payable");
  const [retReason, setRetReason] = useState("");
  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payMode, setPayMode] = useState<"cash" | "upi" | "card" | "netbanking" | "cheque" | "online">("cash");
  const [payRef, setPayRef] = useState("");
  const [uploading, setUploading] = useState(false);

  const returnable = purchase.items.filter((i) => i.qty - i.returnedQty > 0.0005);
  const canDoReturn = canReturn && purchase.status !== "cancelled" && returnable.length > 0;
  const retQty = returnable.reduce((s, i) => s + Math.max(0, num(lines[i.id] ?? "", 0)), 0);

  async function submitCancel() {
    if (!cancelReason.trim()) return r.setError("Cancel reason likhna zaroori hai");
    await r.run(() => cancelPurchaseAction(purchase.id, cancelReason.trim()), {
      success: "Purchase cancel ho gayi — stock reverse ho gaya",
      onOk: () => {
        setCancelOpen(false);
        setCancelReason("");
      },
    });
    router.refresh();
  }

  async function submitReturn() {
    const items = returnable
      .map((i) => ({ purchaseItemId: i.id, qty: num(lines[i.id] ?? "", 0) }))
      .filter((x) => x.qty > 0);
    if (items.length === 0) return r.setError("Kam se kam ek item ki qty daalo");
    for (const it of items) {
      const src = returnable.find((i) => i.id === it.purchaseItemId)!;
      const left = src.qty - src.returnedQty;
      if (it.qty > left + 0.0005) return r.setError(`"${src.productName}" mein sirf ${left} qty return ho sakti hai`);
    }
    await r.run(() => createPurchaseReturnAction({ purchaseId: purchase.id, reason: retReason.trim() || null, settlement, items }), {
      success: "Purchase return save ho gaya",
      onOk: () => {
        setReturnOpen(false);
        setLines({});
        setRetReason("");
      },
    });
    router.refresh();
  }

  async function submitPayment() {
    const amount = num(payAmount, 0);
    if (!(amount > 0)) return r.setError("Amount 0 se zyada hona chahiye");
    if (amount > purchase.due + 0.01) return r.setError(`Due ${money2(purchase.due)} se zyada amount nahi ho sakta`);
    const res = await r.run(
      () =>
        createSupplierPaymentAction({
          supplierId: purchase.supplierId,
          amount,
          mode: payMode,
          reference: payRef.trim() || null,
          note: `Against ${purchase.purchaseNo}`,
          allocations: [{ purchaseId: purchase.id, amount }],
        }),
      {
        success: "Supplier payment record ho gaya",
        onOk: () => {
          setPayOpen(false);
          setPayAmount("");
          setPayRef("");
        },
      }
    );
    if (res !== null) router.refresh();
  }

  async function uploadAttachment(file: File) {
    setUploading(true);
    r.setError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result ?? ""));
        fr.onerror = () => reject(new Error("File read nahi hui"));
        fr.readAsDataURL(file);
      });
      const up = await fetch("/api/v1/media/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataUrl, kind: "purchase-bill", folder: "freak-gym/store" }),
      });
      const upData = (await up.json()) as { url?: string; message?: string };
      if (!up.ok || !upData.url) throw new Error(upData.message || "Upload failed");
      const res = await fetch(`/api/v1/store/purchases/${purchase.id}/attachment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: upData.url }),
      });
      if (!res.ok) throw new Error("Attachment save nahi hua");
      r.setNote("Attachment save ho gaya");
      router.refresh();
    } catch (e) {
      r.setError(e instanceof Error ? e.message : "Attachment upload failed");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-4">
      <Banner error={r.error} note={r.note} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/owner/store/purchases" className="os-btn os-btn-secondary os-btn-sm">← All purchases</Link>
          <StatusTag status={purchase.status} />
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/v1/store/purchases/${purchase.id}/pdf`}
            target="_blank"
            rel="noreferrer"
            className="os-btn os-btn-secondary os-btn-md"
          >
            <Download className="h-4 w-4" /> PDF
          </a>
          {purchase.due > 0.005 && purchase.status !== "cancelled" && (
            <Btn
              variant="success"
              size="md"
              onClick={() => {
                setPayAmount(String(purchase.due));
                setPayOpen(true);
                r.setError(null);
                r.setNote(null);
              }}
            >
              <IndianRupee className="h-4 w-4" /> Record payment
            </Btn>
          )}
          {canDoReturn && (
            <Btn variant="secondary" size="md" onClick={() => setReturnOpen(true)}>
              <RotateCcw className="h-4 w-4" /> Return to supplier
            </Btn>
          )}
          {canCancel && purchase.status !== "cancelled" && (
            <Btn variant="danger" size="md" onClick={() => setCancelOpen(true)}>
              <Ban className="h-4 w-4" /> Cancel purchase
            </Btn>
          )}
        </div>
      </div>

      {purchase.status === "cancelled" && (
        <div className="rounded-xl border border-os-danger/30 bg-os-danger-soft px-3 py-2 text-[12px] font-medium text-os-danger">
          Ye purchase cancel ho chuki hai{purchase.cancelReason ? ` — ${purchase.cancelReason}` : ""}. Stock aur supplier payable reverse kar diya gaya hai.
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-2xl border border-os-line bg-os-surface p-4 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-os-line pb-3">
            <div>
              <h2 className="text-[16px] font-bold text-os-text">{purchase.purchaseNo}</h2>
              <p className="mt-0.5 text-[11.5px] text-os-muted">
                {purchase.supplierName} · purchase date {purchase.purchaseDate}
                {purchase.supplierInvoiceNo ? ` · supplier bill ${purchase.supplierInvoiceNo}` : ""}
                {purchase.supplierInvoiceDate ? ` (${purchase.supplierInvoiceDate})` : ""}
              </p>
            </div>
            <p className="text-[11px] text-os-muted">Created {formatDateTimeIST(purchase.createdAt)}</p>
          </div>

          <div className="overflow-x-auto py-2">
            <table className="w-full min-w-[640px] text-left text-[12px]">
              <thead>
                <tr className="border-b border-os-line text-[10px] tracking-[0.12em] text-os-muted uppercase">
                  <th className="py-2 pr-2 font-semibold">Product</th>
                  <th className="py-2 pr-2 text-right font-semibold">Qty</th>
                  <th className="py-2 pr-2 text-right font-semibold">Free</th>
                  <th className="py-2 pr-2 text-right font-semibold">Rate</th>
                  <th className="py-2 pr-2 text-right font-semibold">GST</th>
                  <th className="py-2 pr-2 text-right font-semibold">Line total</th>
                  <th className="py-2 font-semibold">Batches</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-os-line/60">
                {purchase.items.map((i) => (
                  <tr key={i.id}>
                    <td className="py-2 pr-2">
                      <span className="font-medium text-os-text">{i.productName}</span>
                      {i.returnedQty > 0 && <span className="block text-[10px] font-semibold text-os-warning">Returned {i.returnedQty}</span>}
                    </td>
                    <td className="py-2 pr-2 text-right tabular-nums text-os-secondary">{i.qty}</td>
                    <td className="py-2 pr-2 text-right tabular-nums text-os-muted">{i.freeQty || "—"}</td>
                    <td className="py-2 pr-2 text-right tabular-nums text-os-secondary">{money2(i.rate)}</td>
                    <td className="py-2 pr-2 text-right tabular-nums text-os-secondary">{i.gstPercent}%</td>
                    <td className="py-2 pr-2 text-right font-semibold tabular-nums text-os-text">{money2(i.lineTotal)}</td>
                    <td className="py-2 text-[10.5px] text-os-muted">
                      {i.batches.length === 0
                        ? "—"
                        : i.batches.map((b) => (
                            <span key={b.id} className="block">
                              {b.batchNo ?? "default"}{b.expiryDate ? ` · exp ${b.expiryDate}` : ""} · {b.qtyAvailable}/{b.qtyIn} left
                            </span>
                          ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {purchase.notes && <p className="border-t border-os-line pt-3 text-[11.5px] text-os-muted">Note: {purchase.notes}</p>}

          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-os-line pt-3 text-[11.5px]">
            <Paperclip className="h-3.5 w-3.5 text-os-muted" />
            <span className="text-os-muted">Bill attachment:</span>
            {purchase.attachmentUrl ? (
              <a href={purchase.attachmentUrl} target="_blank" rel="noreferrer" className="font-semibold text-os-accent hover:underline">
                View file
              </a>
            ) : (
              <span className="text-os-muted">none</span>
            )}
            {canReturn && (
              <label className="os-btn os-btn-secondary os-btn-sm cursor-pointer">
                <Upload className="h-3.5 w-3.5" /> {uploading ? "Uploading…" : purchase.attachmentUrl ? "Replace photo" : "Upload bill photo"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={uploading}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void uploadAttachment(file);
                    e.target.value = "";
                  }}
                />
              </label>
            )}
          </div>
        </section>

        <div className="space-y-4">
          <section className="rounded-2xl border border-os-line bg-os-surface p-4 text-[12.5px]">
            <h3 className="mb-2 text-[12px] font-semibold tracking-wide text-os-muted uppercase">Bill summary</h3>
            <Row label="Subtotal" value={money2(purchase.subtotal)} />
            {purchase.discount > 0 && <Row label="Discount" value={`− ${money2(purchase.discount)}`} />}
            <Row label="Taxable value" value={money2(purchase.taxableValue)} />
            {purchase.cgst > 0 && <Row label="CGST" value={money2(purchase.cgst)} />}
            {purchase.sgst > 0 && <Row label="SGST" value={money2(purchase.sgst)} />}
            {purchase.igst > 0 && <Row label="IGST" value={money2(purchase.igst)} />}
            {purchase.otherCharges > 0 && <Row label="Other charges" value={money2(purchase.otherCharges)} />}
            {purchase.roundOff !== 0 && <Row label="Round off" value={money2(purchase.roundOff)} />}
            <div className="mt-1 flex items-center justify-between border-t border-os-line pt-2 text-[15px] font-bold text-os-text">
              <span>Total</span>
              <span className="tabular-nums">{money2(purchase.total)}</span>
            </div>
            <Row label="Paid" value={money2(purchase.paid)} />
            <div className={`flex items-center justify-between text-[13px] font-bold ${purchase.due > 0 ? "text-os-warning" : "text-os-success"}`}>
              <span>{purchase.due > 0 ? "Due to supplier" : "Settled"}</span>
              <span className="tabular-nums">{money2(purchase.due)}</span>
            </div>
          </section>

          <section className="rounded-2xl border border-os-line bg-os-surface p-4">
            <h3 className="mb-2 text-[12px] font-semibold tracking-wide text-os-muted uppercase">Payments</h3>
            {purchase.payments.length === 0 ? (
              <p className="text-[11.5px] text-os-muted">Koi payment record nahi.</p>
            ) : (
              <ul className="space-y-1.5 text-[12px]">
                {purchase.payments.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2">
                    <span className="text-os-secondary">
                      {p.paymentNo} · {p.mode.toUpperCase()} · {p.paidOn}
                    </span>
                    <span className="font-semibold tabular-nums text-os-text">{money2(p.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
            {purchase.due > 0 && (
              <p className="mt-3 text-[11px] text-os-muted">
                Payment record karne ke liye upar “Record payment” dabao ya{" "}
                <Link href={`/owner/store/suppliers/${purchase.supplierId}`} className="font-semibold text-os-accent hover:underline">
                  supplier ledger
                </Link>{" "}
                kholo.
              </p>
            )}
          </section>
        </div>
      </div>

      <Modal
        open={cancelOpen}
        title={`Cancel purchase — ${purchase.purchaseNo}`}
        onClose={() => setCancelOpen(false)}
        footer={
          <>
            <Btn variant="secondary" size="md" onClick={() => setCancelOpen(false)}>Close</Btn>
            <Btn variant="danger" size="md" disabled={r.busy} onClick={() => void submitCancel()}>{r.busy ? "Cancelling…" : "Cancel purchase"}</Btn>
          </>
        }
      >
        <div className="space-y-3">
          <Banner error={r.error} note={r.note} />
          <p className="text-[11.5px] text-os-muted">
            Cancel karne par is purchase se add hua stock (jo abhi tak bika nahi) reverse hoga aur supplier payable kam hoga. Agar stock already bik gaya hai to cancel fail hoga — us case mein purchase return use karo.
          </p>
          <Field label="Cancel reason *">
            <input value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="e.g. Galat supplier bill entry" className={inputCls} />
          </Field>
        </div>
      </Modal>

      <Modal
        open={returnOpen}
        title={`Return to supplier — ${purchase.purchaseNo}`}
        onClose={() => setReturnOpen(false)}
        wide
        footer={
          <>
            <Btn variant="secondary" size="md" onClick={() => setReturnOpen(false)}>Close</Btn>
            <Btn variant="primary" size="md" disabled={r.busy || retQty <= 0} onClick={() => void submitReturn()}>
              {r.busy ? "Saving…" : `Process return (${retQty} qty)`}
            </Btn>
          </>
        }
      >
        <div className="space-y-3">
          <Banner error={r.error} note={r.note} />
          <ul className="space-y-2">
            {purchase.items.map((i) => {
              const left = Math.round((i.qty - i.returnedQty) * 1000) / 1000;
              return (
                <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-os-line p-3">
                  <div>
                    <p className="text-[12.5px] font-semibold text-os-text">{i.productName}</p>
                    <p className="text-[10.5px] text-os-muted">
                      Bought {i.qty} (+{i.freeQty} free) · returned {i.returnedQty} · returnable {left} · rate {money2(i.rate)} · GST {i.gstPercent}%
                    </p>
                  </div>
                  {left > 0.0005 ? (
                    <Field label="Return qty">
                      <input
                        value={lines[i.id] ?? ""}
                        onChange={(e) => setLines((prev) => ({ ...prev, [i.id]: e.target.value }))}
                        inputMode="decimal"
                        placeholder={`max ${left}`}
                        className="os-input w-28"
                      />
                    </Field>
                  ) : (
                    <span className="text-[10.5px] font-semibold text-os-muted uppercase">Fully returned</span>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="text-[11px] text-os-muted">Return stock FEFO batches se nikalti hai (kisi bhi batch ki available qty tak).</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Settlement">
              <select value={settlement} onChange={(e) => setSettlement(e.target.value as typeof settlement)} className={selectCls}>
                <option value="adjust_payable">Adjust against payable (due kam hoga)</option>
                <option value="refund">Cash / bank refund from supplier</option>
                <option value="credit_note">Supplier credit note</option>
              </select>
            </Field>
            <Field label="Reason">
              <input value={retReason} onChange={(e) => setRetReason(e.target.value)} placeholder="e.g. Damaged / near expiry" className={inputCls} />
            </Field>
          </div>
        </div>
      </Modal>

      <Modal
        open={payOpen}
        title={`Record payment — ${purchase.purchaseNo}`}
        onClose={() => setPayOpen(false)}
        footer={
          <>
            <Btn variant="secondary" size="md" onClick={() => setPayOpen(false)}>Close</Btn>
            <Btn variant="success" size="md" disabled={r.busy} onClick={() => void submitPayment()}>{r.busy ? "Saving…" : "Save payment"}</Btn>
          </>
        }
      >
        <div className="space-y-3">
          <Banner error={r.error} note={r.note} />
          <p className="text-[11.5px] text-os-muted">
            Supplier <span className="font-semibold text-os-text">{purchase.supplierName}</span> · Bill due{" "}
            <span className="font-semibold text-os-warning">{money2(purchase.due)}</span>
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Amount (₹) *">
              <input value={payAmount} onChange={(e) => setPayAmount(e.target.value)} inputMode="decimal" className={inputCls} />
            </Field>
            <Field label="Mode">
              <select value={payMode} onChange={(e) => setPayMode(e.target.value as typeof payMode)} className={selectCls}>
                {(["cash", "upi", "card", "netbanking", "cheque", "online"] as const).map((m) => (
                  <option key={m} value={m}>{m === "upi" ? "UPI" : m === "netbanking" ? "Netbanking" : m[0].toUpperCase() + m.slice(1)}</option>
                ))}
              </select>
            </Field>
            <Field label="Reference (UTR / cheque no)" className="sm:col-span-2">
              <input value={payRef} onChange={(e) => setPayRef(e.target.value)} className={inputCls} />
            </Field>
          </div>
          <p className="text-[11px] text-os-muted">Amount seedha is purchase bill ke against allocate hoga.</p>
        </div>
      </Modal>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-os-secondary">
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ban, Download, IndianRupee, MessageCircle, MessageSquare, Printer, RotateCcw } from "lucide-react";
import { cancelSaleAction, collectPaymentAction, createSaleReturnAction } from "@/app/actions/store";
import type { SaleDetail } from "@/lib/os/store/pos";
import { formatDateTimeIST } from "@/lib/os/format";
import { Banner, Btn, Field, Modal, SectionCard, StatusTag, inputCls, money2, num, selectCls, useRunner } from "./kit";

const PAY_MODES = ["cash", "upi", "card", "netbanking", "cheque", "online"] as const;
type PayMode = (typeof PAY_MODES)[number];

const RETURN_REASONS = [
  { value: "damaged", label: "Damaged" },
  { value: "wrong_item", label: "Wrong item" },
  { value: "expired", label: "Expired" },
  { value: "customer_refused", label: "Customer refused" },
  { value: "other", label: "Other" },
] as const;

const REFUND_MODES = [
  { value: "cash", label: "Cash refund" },
  { value: "upi", label: "UPI refund" },
  { value: "card", label: "Card refund" },
  { value: "netbanking", label: "Netbanking refund" },
  { value: "credit_note", label: "Credit note (store credit)" },
] as const;

export default function SaleDetailClient({
  sale,
  actor,
  canCancel,
  canRefund,
  canCollect,
  store,
  autoPrint,
}: {
  sale: SaleDetail;
  actor: { userId: string; role: "owner" | "staff" };
  canCancel: boolean;
  canRefund: boolean;
  canCollect: boolean;
  store: {
    name: string;
    address: string;
    phone: string;
    gstin: string;
    invoiceFooter: string;
    invoiceTerms: string;
    invoiceShowHsn: boolean;
    logoUrl: string;
    invoiceLogoOn: boolean;
    invoiceTemplate: "a4" | "thermal_80" | "thermal_58";
    upiId: string;
    upiQrUrl: string;
  };
  autoPrint: boolean;
}) {
  const router = useRouter();
  const r = useRunner();
  const [payOpen, setPayOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [returnOpen, setReturnOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [sharePhone, setSharePhone] = useState(sale.customerPhone ?? "");
  const [sharing, setSharing] = useState<"whatsapp" | "sms" | null>(null);

  // collect payment state
  const [payRows, setPayRows] = useState<{ mode: PayMode; amount: string; reference: string }[]>([
    { mode: "cash", amount: String(sale.due), reference: "" },
  ]);
  // cancel state
  const [cancelReason, setCancelReason] = useState("");
  const [cancelPin, setCancelPin] = useState("");
  // return state
  const [retLines, setRetLines] = useState<Record<string, { qty: string; restock: string; reason: (typeof RETURN_REASONS)[number]["value"] }>>({});
  const [refundMode, setRefundMode] = useState<(typeof REFUND_MODES)[number]["value"]>("cash");
  const [retNote, setRetNote] = useState("");

  useEffect(() => {
    if (!autoPrint) return;
    const t = setTimeout(() => window.print(), 350);
    return () => clearTimeout(t);
  }, [autoPrint]);

  const totalQty = useMemo(() => sale.items.reduce((s, i) => s + i.qty, 0), [sale.items]);
  const returnQtyTotal = useMemo(
    () => sale.items.reduce((s, i) => s + Math.max(0, num(retLines[i.id]?.qty ?? "", 0)), 0),
    [sale.items, retLines]
  );

  function setRetLine(id: string, patch: Partial<{ qty: string; restock: string; reason: (typeof RETURN_REASONS)[number]["value"] }>) {
    setRetLines((prev) => {
      const cur = prev[id] ?? { qty: "", restock: "", reason: "customer_refused" as const };
      const next = { ...cur, ...patch };
      if (patch.qty !== undefined && cur.restock === "" && patch.restock === undefined) next.restock = patch.qty;
      return { ...prev, [id]: next };
    });
  }

  async function submitPayment() {
    const payments = payRows
      .filter((p) => num(p.amount, 0) > 0)
      .map((p) => ({ mode: p.mode, amount: num(p.amount, 0), reference: p.reference.trim() || null }));
    if (payments.length === 0) return r.setError("Kam se kam ek payment row mein amount daalo");
    const total = Math.round(payments.reduce((s, p) => s + p.amount, 0) * 100) / 100;
    if (total > sale.due + 0.01) return r.setError(`Payment due (${money2(sale.due)}) se zyada hai`);
    await r.run(() => collectPaymentAction(sale.id, payments), {
      success: "Payment collect ho gaya",
      onOk: () => {
        setPayOpen(false);
        setPayRows([{ mode: "cash", amount: "", reference: "" }]);
      },
    });
    router.refresh();
  }

  async function submitCancel() {
    if (!cancelReason.trim()) return r.setError("Cancel reason likhna zaroori hai");
    await r.run(
      () => cancelSaleAction(sale.id, { reason: cancelReason.trim(), approval: cancelPin.trim() ? { pin: cancelPin.trim() } : null }),
      {
        success: "Sale cancel ho gayi — stock wapas add ho gaya",
        onOk: () => {
          setCancelOpen(false);
          setCancelReason("");
          setCancelPin("");
        },
      }
    );
    router.refresh();
  }

  async function submitReturn() {
    const items = sale.items
      .map((i) => {
        const l = retLines[i.id];
        const qty = num(l?.qty ?? "", 0);
        return {
          saleItemId: i.id,
          qty,
          restockQty: l && l.restock.trim() !== "" ? Math.min(qty, Math.max(0, num(l.restock, qty))) : qty,
          reason: l?.reason ?? ("other" as const),
        };
      })
      .filter((x) => x.qty > 0);
    if (items.length === 0) return r.setError("Return ke liye kam se kam ek item ki qty daalo");
    await r.run(
      () => createSaleReturnAction({ saleId: sale.id, items, refundMode, reason: retNote.trim() || null }),
      {
        success: "Return process ho gaya",
        onOk: () => {
          setReturnOpen(false);
          setRetLines({});
          setRetNote("");
        },
      }
    );
    router.refresh();
  }

  async function share(channel: "whatsapp" | "sms") {
    // Popup blocker se bachne ke liye window pehle kholo (user gesture ke andar).
    const w = window.open("", "_blank");
    setSharing(channel);
    r.setError(null);
    try {
      const res = await fetch(`/api/v1/store/sales/${sale.id}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel, phone: sharePhone.trim() || null }),
      });
      const payload = (await res.json()) as { data?: { link?: string }; message?: string };
      if (!res.ok || !payload.data?.link) throw new Error(payload.message || "Share link ban nahi paya");
      if (w) w.location.href = payload.data.link;
      else window.open(payload.data.link, "_blank");
      setShareOpen(false);
    } catch (e) {
      w?.close();
      r.setError(e instanceof Error ? e.message : "Share nahi hua");
    } finally {
      setSharing(null);
    }
  }

  const canReturn = canRefund && sale.status !== "cancelled" && sale.items.some((i) => i.qty - i.returnedQty > 0.0005);

  return (
    <div className="space-y-4">
      <style>{`@media print { body * { visibility: hidden !important; } #sale-print, #sale-print * { visibility: visible !important; } #sale-print { position: absolute; left: 0; top: 0; width: 100%; border: 0 !important; box-shadow: none !important; background: #fff !important; color: #000 !important; } .no-print { display: none !important; } }`}</style>

      <div className="no-print">
        <Banner error={r.error} note={r.note} />
      </div>

      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <Link href="/owner/store/sales" className="os-btn os-btn-secondary os-btn-sm">
            ← All sales
          </Link>
          <Link href="/owner/store/sales/returns" className="os-btn os-btn-ghost os-btn-sm">
            Returns
          </Link>
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn variant="secondary" size="md" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print invoice
          </Btn>
          <Btn
            variant="secondary"
            size="md"
            onClick={() => window.open(`/api/v1/store/sales/${sale.id}/invoice?format=thermal&print=1`, "_blank")}
          >
            <Printer className="h-4 w-4" /> Thermal receipt
          </Btn>
          <a
            href={`/api/v1/store/sales/${sale.id}/invoice?format=pdf`}
            target="_blank"
            rel="noreferrer"
            className="os-btn os-btn-secondary os-btn-md"
          >
            <Download className="h-4 w-4" /> PDF
          </a>
          <Btn variant="secondary" size="md" onClick={() => setShareOpen(true)}>
            <MessageCircle className="h-4 w-4" /> Share
          </Btn>
          {canCollect && sale.due > 0.004 && sale.status !== "cancelled" && (
            <Btn variant="success" size="md" onClick={() => setPayOpen(true)}>
              <IndianRupee className="h-4 w-4" /> Collect {money2(sale.due)}
            </Btn>
          )}
          {canReturn && (
            <Btn variant="secondary" size="md" onClick={() => setReturnOpen(true)}>
              <RotateCcw className="h-4 w-4" /> Return items
            </Btn>
          )}
          {canCancel && sale.status !== "cancelled" && (
            <Btn variant="danger" size="md" onClick={() => setCancelOpen(true)}>
              <Ban className="h-4 w-4" /> Cancel sale
            </Btn>
          )}
        </div>
      </div>

      {sale.status === "cancelled" && (
        <div className="no-print rounded-xl border border-os-danger/30 bg-os-danger-soft px-3 py-2 text-[12px] font-medium text-os-danger">
          Ye sale {sale.cancelledAt ? formatDateTimeIST(sale.cancelledAt) : ""} par cancel ho chuki hai
          {sale.cancelReason ? ` — ${sale.cancelReason}` : ""}.
        </div>
      )}

      {/* ------------------------------ invoice ------------------------------ */}
      <div
        id="sale-print"
        className={`rounded-2xl border border-os-line bg-os-surface p-5 ${
          store.invoiceTemplate === "thermal_58" ? "max-w-[280px]" : store.invoiceTemplate === "thermal_80" ? "max-w-[360px]" : ""
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-os-line pb-4">
          <div>
            {store.invoiceLogoOn && store.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={store.logoUrl} alt="Store logo" className="mb-1 h-10 w-auto object-contain" />
            ) : null}
            <h2 className="text-[17px] font-bold text-os-text">{store.name || "Store Invoice"}</h2>
            {store.address && <p className="mt-0.5 max-w-xs text-[11px] whitespace-pre-line text-os-muted">{store.address}</p>}
            <p className="mt-0.5 text-[11px] text-os-muted">
              {store.phone ? `Phone: ${store.phone}` : ""}
              {store.gstin ? `${store.phone ? " · " : ""}GSTIN: ${store.gstin}` : ""}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-semibold tracking-[0.16em] text-os-muted uppercase">Tax Invoice</p>
            <p className="text-[16px] font-bold text-os-text">{sale.invoiceNo}</p>
            <p className="text-[11px] text-os-muted">{formatDateTimeIST(sale.createdAt)}</p>
            <div className="mt-1 inline-flex">
              <StatusTag status={sale.status} />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-os-line py-3 text-[12px]">
          <div>
            <p className="text-[10px] font-semibold tracking-wide text-os-muted uppercase">Bill to</p>
            <p className="mt-0.5 font-semibold text-os-text">{sale.customerName ?? "Walk-in customer"}</p>
            {sale.customerPhone && <p className="text-os-muted">{sale.customerPhone}</p>}
          </div>
          <div className="text-right">
            <p className="text-[10px] font-semibold tracking-wide text-os-muted uppercase">Billed by</p>
            <p className="mt-0.5 text-os-secondary">{sale.createdByName ?? "—"}</p>
            {sale.dueDate && sale.due > 0 && <p className="text-os-warning">Due date: {sale.dueDate}</p>}
          </div>
        </div>

        <div className="overflow-x-auto py-2">
          <table className="w-full min-w-[560px] text-left text-[12px]">
            <thead>
              <tr className="border-b border-os-line text-[10px] tracking-[0.12em] text-os-muted uppercase">
                <th className="py-2 pr-2 font-semibold">#</th>
                <th className="py-2 pr-2 font-semibold">Item</th>
                {store.invoiceShowHsn && <th className="py-2 pr-2 font-semibold">HSN</th>}
                <th className="py-2 pr-2 text-right font-semibold">Qty</th>
                <th className="py-2 pr-2 text-right font-semibold">Rate</th>
                <th className="py-2 pr-2 text-right font-semibold">Disc</th>
                <th className="py-2 pr-2 text-right font-semibold">GST</th>
                <th className="py-2 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-os-line/60">
              {sale.items.map((i, idx) => (
                <tr key={i.id}>
                  <td className="py-2 pr-2 text-os-muted">{idx + 1}</td>
                  <td className="py-2 pr-2">
                    <span className="font-medium text-os-text">{i.productName}</span>
                    {i.sku && <span className="block text-[10px] text-os-muted">SKU {i.sku}</span>}
                    {i.returnedQty > 0 && <span className="block text-[10px] font-semibold text-os-warning">Returned {i.returnedQty} {i.qty === i.returnedQty ? "(full)" : ""}</span>}
                  </td>
                  {store.invoiceShowHsn && <td className="py-2 pr-2 text-os-muted">{i.hsnCode ?? "—"}</td>}
                  <td className="py-2 pr-2 text-right tabular-nums text-os-secondary">{i.qty}</td>
                  <td className="py-2 pr-2 text-right tabular-nums text-os-secondary">{money2(i.price)}</td>
                  <td className="py-2 pr-2 text-right tabular-nums text-os-secondary">{i.discountAmount > 0 ? `− ${money2(i.discountAmount)}` : "—"}</td>
                  <td className="py-2 pr-2 text-right tabular-nums text-os-secondary">
                    {i.gstPercent}%
                    <span className="block text-[10px] text-os-muted">{money2(i.cgst + i.sgst + i.igst)}</span>
                  </td>
                  <td className="py-2 text-right font-semibold tabular-nums text-os-text">{money2(i.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap justify-between gap-4 border-t border-os-line pt-3 text-[12px]">
          <div className="max-w-xs space-y-1 text-[11px] text-os-muted">
            {sale.notes && <p>Note: {sale.notes}</p>}
            {sale.discount > 0 && (
              <p>
                Discount: {money2(sale.discount)}
                {sale.discountApprovedBy ? " (manager approved)" : ""}
                {sale.discountReason ? ` — ${sale.discountReason}` : ""}
              </p>
            )}
            <div className="pt-1">
              {sale.payments.filter((p) => !p.reversedAt).map((p) => (
                <p key={p.id}>
                  {p.mode.replace(/_/g, " ").toUpperCase()} · {money2(p.amount)}
                  {p.reference ? ` · ${p.reference}` : ""}
                  {p.creditNoteId ? " · credit note" : ""}
                </p>
              ))}
            </div>
            {store.upiQrUrl && (
              <div className="flex items-center gap-2 pt-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={store.upiQrUrl} alt="UPI QR" className="h-16 w-16 rounded border border-os-line object-contain" />
                <div className="text-[10px]">
                  <p className="font-semibold text-os-secondary">Scan to pay</p>
                  {store.upiId && <p>{store.upiId}</p>}
                </div>
              </div>
            )}
          </div>
          <div className="w-full max-w-[260px] space-y-1">
            <InvRow label="Subtotal" value={money2(sale.subtotal)} />
            {sale.discount > 0 && <InvRow label="Discount" value={`− ${money2(sale.discount)}`} />}
            <InvRow label="Taxable value" value={money2(sale.taxableValue)} />
            {sale.cgst > 0 && <InvRow label="CGST" value={money2(sale.cgst)} />}
            {sale.sgst > 0 && <InvRow label="SGST" value={money2(sale.sgst)} />}
            {sale.igst > 0 && <InvRow label="IGST" value={money2(sale.igst)} />}
            {sale.roundOff !== 0 && <InvRow label="Round off" value={money2(sale.roundOff)} />}
            <div className="flex items-center justify-between border-t border-os-line pt-1.5 text-[15px] font-bold text-os-text">
              <span>Total</span>
              <span className="tabular-nums">{money2(sale.total)}</span>
            </div>
            <InvRow label="Paid" value={money2(sale.paid)} />
            {sale.due > 0 && (
              <div className="flex items-center justify-between text-[13px] font-bold text-os-warning">
                <span>Due</span>
                <span className="tabular-nums">{money2(sale.due)}</span>
              </div>
            )}
          </div>
        </div>

        {(store.invoiceTerms || store.invoiceFooter) && (
          <div className="mt-4 space-y-0.5 border-t border-os-line pt-3 text-[10.5px] text-os-muted">
            {store.invoiceTerms && <p>{store.invoiceTerms}</p>}
            {store.invoiceFooter && <p className="font-medium">{store.invoiceFooter}</p>}
          </div>
        )}
      </div>

      {/* ------------------------------ history ------------------------------ */}
      <div className="no-print rounded-2xl border border-os-line bg-os-surface p-4">
        <h3 className="text-[11px] font-semibold tracking-[0.14em] text-os-muted uppercase">History</h3>
        <ul className="mt-2 space-y-1.5 text-[11.5px] text-os-secondary">
          <li>
            <span className="font-semibold text-os-text">Bill created</span> — {formatDateTimeIST(sale.createdAt)}
            {sale.createdByName ? ` · ${sale.createdByName}` : ""}
          </li>
          {sale.payments
            .filter((p) => !p.reversedAt)
            .map((p) => (
              <li key={p.id}>
                <span className="font-semibold text-os-text">Payment {money2(p.amount)}</span> ({p.mode.replace(/_/g, " ")}) — {formatDateTimeIST(p.paidAt)}
                {p.receivedBy ? ` · ${p.receivedBy}` : ""}
              </li>
            ))}
          {sale.payments
            .filter((p) => p.reversedAt)
            .map((p) => (
              <li key={p.id} className="text-os-muted">
                Payment reversed {money2(p.amount)} ({p.mode.replace(/_/g, " ")})
              </li>
            ))}
          {sale.dueDate && sale.due > 0 && <li>Due date {sale.dueDate}</li>}
          {sale.cancelledAt && (
            <li className="text-os-danger">
              Sale cancelled — {formatDateTimeIST(sale.cancelledAt)}
              {sale.cancelReason ? ` · ${sale.cancelReason}` : ""}
            </li>
          )}
        </ul>
      </div>

      {/* ------------------------------ collect payment ------------------------------ */}
      <Modal
        open={payOpen}
        title={`Collect payment — due ${money2(sale.due)}`}
        onClose={() => setPayOpen(false)}
        footer={
          <>
            <Btn variant="secondary" size="md" onClick={() => setPayOpen(false)}>Close</Btn>
            <Btn variant="success" size="md" disabled={r.busy} onClick={() => void submitPayment()}>{r.busy ? "Saving…" : "Collect payment"}</Btn>
          </>
        }
      >
        <div className="space-y-3">
          <Banner error={r.error} note={r.note} />
          <p className="text-[11.5px] text-os-muted">
            Invoice {sale.invoiceNo} · Total {money2(sale.total)} · Paid {money2(sale.paid)} · Due <span className="font-semibold text-os-warning">{money2(sale.due)}</span>
          </p>
          {payRows.map((p, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <select
                value={p.mode}
                onChange={(e) => setPayRows((prev) => prev.map((x, idx) => (idx === i ? { ...x, mode: e.target.value as PayMode } : x)))}
                className="os-select w-28"
              >
                {PAY_MODES.map((m) => (
                  <option key={m} value={m}>{m === "upi" ? "UPI" : m === "netbanking" ? "Netbanking" : m[0].toUpperCase() + m.slice(1)}</option>
                ))}
              </select>
              <input
                value={p.amount}
                onChange={(e) => setPayRows((prev) => prev.map((x, idx) => (idx === i ? { ...x, amount: e.target.value } : x)))}
                inputMode="decimal"
                placeholder="Amount"
                className={inputCls}
              />
              <input
                value={p.reference}
                onChange={(e) => setPayRows((prev) => prev.map((x, idx) => (idx === i ? { ...x, reference: e.target.value } : x)))}
                placeholder="Ref (optional)"
                className="os-input w-32"
              />
              {payRows.length > 1 && (
                <button type="button" onClick={() => setPayRows((prev) => prev.filter((_, idx) => idx !== i))} className="px-1 text-os-danger">✕</button>
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={() => setPayRows((prev) => [...prev, { mode: "cash", amount: "", reference: "" }])}
            className="text-[11px] font-semibold text-os-accent hover:underline"
          >
            + Split payment row
          </button>
        </div>
      </Modal>

      {/* ------------------------------ cancel ------------------------------ */}
      <Modal
        open={cancelOpen}
        title={`Cancel sale — ${sale.invoiceNo}`}
        onClose={() => setCancelOpen(false)}
        footer={
          <>
            <Btn variant="secondary" size="md" onClick={() => setCancelOpen(false)}>Close</Btn>
            <Btn variant="danger" size="md" disabled={r.busy} onClick={() => void submitCancel()}>{r.busy ? "Cancelling…" : "Cancel sale"}</Btn>
          </>
        }
      >
        <div className="space-y-3">
          <Banner error={r.error} note={r.note} />
          <p className="text-[11.5px] text-os-muted">
            Cancel karne par stock wapas add ho jayega aur payments reverse mark honge. Ye action audit log mein record hoga.
          </p>
          <Field label="Cancel reason *">
            <input value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="e.g. Customer ne galat item liya" className={inputCls} />
          </Field>
          <Field label="Manager PIN (agar aapki cancel permission limited hai)">
            <input
              value={cancelPin}
              onChange={(e) => setCancelPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              inputMode="numeric"
              placeholder="4–6 digit PIN"
              className={inputCls}
            />
          </Field>
        </div>
      </Modal>

      {/* ------------------------------ return ------------------------------ */}
      <Modal
        open={returnOpen}
        title={`Return items — ${sale.invoiceNo}`}
        onClose={() => setReturnOpen(false)}
        wide
        footer={
          <>
            <Btn variant="secondary" size="md" onClick={() => setReturnOpen(false)}>Close</Btn>
            <Btn variant="primary" size="md" disabled={r.busy || returnQtyTotal <= 0} onClick={() => void submitReturn()}>
              {r.busy ? "Processing…" : `Process return (${returnQtyTotal} qty)`}
            </Btn>
          </>
        }
      >
        <div className="space-y-3">
          <Banner error={r.error} note={r.note} />
          <ul className="space-y-2">
            {sale.items.map((i) => {
              const left = Math.round((i.qty - i.returnedQty) * 1000) / 1000;
              const l = retLines[i.id];
              return (
                <li key={i.id} className="rounded-xl border border-os-line p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-[12.5px] font-semibold text-os-text">{i.productName}</p>
                      <p className="text-[10.5px] text-os-muted">
                        Bought {i.qty} · returned {i.returnedQty} · returnable {left} · rate {money2(i.price)}
                      </p>
                    </div>
                    {left > 0.0005 ? (
                      <div className="grid grid-cols-3 gap-2">
                        <Field label="Return qty">
                          <input
                            value={l?.qty ?? ""}
                            onChange={(e) => setRetLine(i.id, { qty: e.target.value })}
                            inputMode="decimal"
                            placeholder={`max ${left}`}
                            className="os-input w-24"
                          />
                        </Field>
                        <Field label="Restock qty">
                          <input
                            value={l?.restock ?? ""}
                            onChange={(e) => setRetLine(i.id, { restock: e.target.value })}
                            inputMode="decimal"
                            placeholder="= return qty"
                            className="os-input w-24"
                          />
                        </Field>
                        <Field label="Reason">
                          <select
                            value={l?.reason ?? "customer_refused"}
                            onChange={(e) => setRetLine(i.id, { reason: e.target.value as (typeof RETURN_REASONS)[number]["value"] })}
                            className="os-select w-36"
                          >
                            {RETURN_REASONS.map((x) => (
                              <option key={x.value} value={x.value}>{x.label}</option>
                            ))}
                          </select>
                        </Field>
                      </div>
                    ) : (
                      <span className="text-[11px] font-semibold text-os-muted uppercase">{i.returnedQty >= i.qty ? "Fully returned" : "Not returnable"}</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="text-[11px] text-os-muted">
            Restock qty = wapas stock mein add hogi (damaged/expired items ke liye 0 rakho). Refund pehle outstanding due adjust karega, bacha amount refund mode se diya jayega.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Refund mode">
              <select value={refundMode} onChange={(e) => setRefundMode(e.target.value as typeof refundMode)} className={selectCls}>
                {REFUND_MODES.map((m) => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
            </Field>
            <Field label="Note">
              <input value={retNote} onChange={(e) => setRetNote(e.target.value)} placeholder="Optional" className={inputCls} />
            </Field>
          </div>
        </div>
      </Modal>

      {/* ------------------------------ share ------------------------------ */}
      <Modal
        open={shareOpen}
        title={`Share invoice ${sale.invoiceNo}`}
        onClose={() => setShareOpen(false)}
        footer={<Btn variant="secondary" size="md" onClick={() => setShareOpen(false)}>Close</Btn>}
      >
        <div className="space-y-3">
          <Banner error={r.error} note={r.note} />
          <Field label="Customer phone" hint="Khali chhodo to sale par saved phone use hoga">
            <input value={sharePhone} onChange={(e) => setSharePhone(e.target.value)} inputMode="tel" placeholder="10-digit mobile" className={inputCls} />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Btn variant="success" size="md" disabled={sharing !== null} onClick={() => void share("whatsapp")}>
              <MessageCircle className="h-4 w-4" /> {sharing === "whatsapp" ? "Opening…" : "WhatsApp"}
            </Btn>
            <Btn variant="secondary" size="md" disabled={sharing !== null} onClick={() => void share("sms")}>
              <MessageSquare className="h-4 w-4" /> {sharing === "sms" ? "Opening…" : "SMS"}
            </Btn>
          </div>
          <p className="text-[11px] text-os-muted">
            Invoice summary message banega aur WhatsApp / SMS app mein pre-filled khulega. Share audit log mein record hota hai.
          </p>
        </div>
      </Modal>
    </div>
  );
}

function InvRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-os-secondary">
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

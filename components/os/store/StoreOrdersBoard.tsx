"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Clock, Eye, PackageCheck, X } from "lucide-react";
import type { AdminOrderRow } from "@/lib/os/store/member-orders";
import { formatDateTimeIST, formatINR } from "@/lib/os/format";
import { Empty, Panel, Tag } from "@/components/os/owner/OwnerModule";

type Action = "confirm" | "reject" | "request_correction" | "ready" | "complete" | "cancel" | "record_payment";

const STATUS_TONE: Record<string, "ok" | "bad" | "warn" | "neutral"> = {
  completed: "ok",
  confirmed: "ok",
  ready_for_pickup: "ok",
  payment_submitted: "warn",
  payment_pending: "warn",
  need_correction: "warn",
  rejected: "bad",
  cancelled: "bad",
};

function isPdf(url: string): boolean {
  return url.startsWith("data:application/pdf") || url.includes("/raw/upload/") || /\.pdf(\?|$)/i.test(url);
}

export default function StoreOrdersBoard({
  orders,
  tabs,
  active,
}: {
  orders: AdminOrderRow[];
  tabs: { id: string; label: string }[];
  active: string;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [editOrder, setEditOrder] = useState<AdminOrderRow | null>(null);
  const [editQty, setEditQty] = useState<Record<string, string>>({});

  async function act(id: string, action: Action) {
    setError(null);
    let reason = "";
    let pickupCode = "";
    let amount = 0;
    if (action === "record_payment") {
      const raw = window.prompt("Amount collected at counter (₹):") ?? "";
      amount = Number(raw);
      if (!(amount > 0)) return;
    }
    if (action === "reject" || action === "request_correction" || action === "cancel") {
      const label =
        action === "reject" ? "Rejection reason:" : action === "cancel" ? "Cancel reason:" : "Correction note (member ko will show):";
      reason = window.prompt(label) ?? "";
      if (!reason.trim()) return;
    }
    if (action === "complete") {
      pickupCode = window.prompt("Enter member's 6-digit Pickup Code:") ?? "";
      if (!pickupCode.trim()) return;
    }
    setBusyId(id);
    try {
      const res = await fetch(`/api/v1/store/orders/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason, pickupCode, amount }),
      });
      const data = (await res.json()) as { message?: string };
      if (!res.ok) setError(data.message ?? "Action failed");
      else router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setBusyId(null);
    }
  }

  async function saveEdit() {
    if (!editOrder) return;
    setBusyId(editOrder.id);
    setError(null);
    try {
      for (const it of editOrder.items) {
        const next = Number(editQty[it.id]);
        if (!Number.isFinite(next) || next < 0 || next === it.qty) continue;
        const res = await fetch(`/api/v1/store/orders/${editOrder.id}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "edit_item", itemId: it.id, qty: next }),
        });
        const d = (await res.json().catch(() => ({}))) as { message?: string };
        if (!res.ok) throw new Error(d.message ?? "Item update failed");
      }
      setEditOrder(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Item update failed");
    } finally {
      setBusyId(null);
    }
  }

  const pendingCount = orders.filter((o) => o.status === "payment_submitted").length;

  return (
    <div className="space-y-4">
      {error && (
        <p className="rounded-xl border border-os-danger/30 bg-os-danger/10 px-3.5 py-2.5 text-xs text-os-danger">{error}</p>
      )}

      {previewUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setPreviewUrl(null)}>
          <div className="max-h-[85vh] max-w-lg overflow-auto rounded-2xl border border-os-line bg-os-surface p-3" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between">
              <p className="text-xs font-semibold text-os-text">Payment Proof</p>
              <button type="button" onClick={() => setPreviewUrl(null)} className="text-xs text-os-muted hover:text-os-text">
                Close
              </button>
            </div>
            {isPdf(previewUrl) ? (
              <iframe src={previewUrl} title="Payment proof PDF" className="h-[70vh] w-full rounded-lg" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previewUrl} alt="Payment proof" className="max-h-[70vh] w-full rounded-lg object-contain" />
            )}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        {tabs.map((t) => (
          <Link
            key={t.id}
            href={t.id === "all" ? "/owner/store/orders" : `/owner/store/orders?status=${t.id}`}
            className={`rounded-lg px-3 py-1.5 text-[11px] font-semibold transition ${
              active === t.id
                ? "bg-os-accent text-white"
                : "border border-os-line bg-os-surface text-os-secondary hover:border-os-accent/40 hover:text-os-text"
            }`}
          >
            {t.label}
            {t.id === "payment_submitted" && pendingCount > 0 ? ` (${pendingCount})` : ""}
          </Link>
        ))}
      </div>

      <Panel title={`Member Orders (${orders.length})`}>
        {orders.length === 0 ? (
          <Empty title="Is filter me any order not is" hint="Member app se product order aayega to yahan will show." />
        ) : (
          <div className="divide-y divide-os-line/70">
            {orders.map((o) => (
              <div key={o.id} className="space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-os-text">{o.orderNo}</span>
                      <Tag tone={STATUS_TONE[o.status] ?? "neutral"}>{o.status.replace(/_/g, " ")}</Tag>
                      <Tag tone="neutral">{o.paymentStatus}</Tag>
                      <span className="text-xs text-os-muted">{formatDateTimeIST(o.createdAt)}</span>
                    </div>
                    <p className="text-xs text-os-text">
                      <strong>{o.memberName}</strong>
                      {o.memberCode ? ` (${o.memberCode})` : ""} · {o.memberPhone ?? "No phone"}
                      {o.memberStatus ? ` · membership: ${o.memberStatus}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-os-text">{formatINR(o.total)}</p>
                    <p className="text-[11px] text-os-muted">Paid: {formatINR(o.amountPaid)}</p>
                  </div>
                </div>

                <div className="rounded-xl border border-os-line/70 bg-os-inset/40 px-3 py-2 text-[11.5px] text-os-secondary">
                  {o.items.map((it) => (
                    <div key={it.id} className="flex justify-between gap-2">
                      <span>
                        {it.name}
                        {it.variantName ? ` - ${it.variantName}` : ""} × {it.qty}
                      </span>
                      <span className="tabular-nums">{formatINR(it.lineTotal)}</span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] text-os-muted">
                  <span>{o.fulfillmentType === "delivery" ? "Delivery" : "Pickup"}</span>
                  {o.fulfillmentType === "delivery" && o.deliveryAddress ? (
                    <span className="text-os-secondary">Address: {o.deliveryAddress}</span>
                  ) : null}
                  {o.latestUtr ? <span>UTR: <span className="font-mono text-os-secondary">{o.latestUtr}</span></span> : null}
                  {o.loyaltyPoints > 0 ? <span>{o.loyaltyPoints} loyalty points used</span> : null}
                  {o.payLater ? <span className="text-os-warning">Pay later (account due)</span> : null}
                  {o.pickupCode ? <span>Pickup code: <span className="font-mono font-semibold text-os-text">{o.pickupCode}</span></span> : null}
                  {o.invoiceNo ? (
                    <Link href={`/owner/store/sales/${o.saleId}`} className="text-os-accent hover:underline">
                      Invoice {o.invoiceNo}
                    </Link>
                  ) : null}
                  {o.rejectionReason ? <span className="text-os-danger">{o.rejectionReason}</span> : null}
                  {o.adminNote ? <span className="text-os-warning">{o.adminNote}</span> : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {o.payments[0]?.proofUrl && (
                    <button type="button" onClick={() => setPreviewUrl(o.payments[0].proofUrl)} className="os-btn os-btn-secondary os-btn-sm">
                      <Eye className="h-3.5 w-3.5" /> Receipt
                    </button>
                  )}
                  {(o.status === "payment_submitted" || (o.payLater && o.status === "payment_pending")) && (
                    <>
                      <button type="button" disabled={busyId === o.id} onClick={() => void act(o.id, "confirm")} className="os-btn os-btn-primary os-btn-sm">
                        <Check className="h-3.5 w-3.5" /> Confirm
                      </button>
                      <button type="button" disabled={busyId === o.id} onClick={() => void act(o.id, "request_correction")} className="os-btn os-btn-secondary os-btn-sm">
                        Correction
                      </button>
                      <button type="button" disabled={busyId === o.id} onClick={() => void act(o.id, "reject")} className="os-btn os-btn-sm border border-os-danger/30 bg-os-danger/10 text-os-danger">
                        <X className="h-3.5 w-3.5" /> Reject
                      </button>
                    </>
                  )}
                  {o.status === "confirmed" && (
                    <button type="button" disabled={busyId === o.id} onClick={() => void act(o.id, "ready")} className="os-btn os-btn-primary os-btn-sm">
                      <PackageCheck className="h-3.5 w-3.5" /> Mark Ready
                    </button>
                  )}
                  {(o.status === "confirmed" || o.status === "ready_for_pickup") && (
                    <button type="button" disabled={busyId === o.id} onClick={() => void act(o.id, "complete")} className="os-btn os-btn-secondary os-btn-sm">
                      <Clock className="h-3.5 w-3.5" /> Handover (Code)
                    </button>
                  )}
                  {["payment_pending", "payment_submitted", "need_correction"].includes(o.status) && (
                    <button type="button" disabled={busyId === o.id} onClick={() => void act(o.id, "record_payment")} className="os-btn os-btn-secondary os-btn-sm">
                      Record payment
                    </button>
                  )}
                  {o.saleId && ["confirmed", "ready_for_pickup", "completed"].includes(o.status) && (
                    <Link href={`/owner/store/sales/${o.saleId}`} className="os-btn os-btn-secondary os-btn-sm">
                      Return / Refund
                    </Link>
                  )}
                  {["payment_pending", "payment_submitted", "need_correction"].includes(o.status) && (
                    <button
                      type="button"
                      disabled={busyId === o.id}
                      onClick={() => {
                        setEditOrder(o);
                        setEditQty(Object.fromEntries(o.items.map((i) => [i.id, String(i.qty)])));
                      }}
                      className="os-btn os-btn-secondary os-btn-sm"
                    >
                      Edit items
                    </button>
                  )}
                  {!["completed", "cancelled", "rejected"].includes(o.status) && (
                    <button type="button" disabled={busyId === o.id} onClick={() => void act(o.id, "cancel")} className="os-btn os-btn-sm border border-os-line text-os-muted hover:text-os-danger">
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {editOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setEditOrder(null)}>
          <div className="w-full max-w-md space-y-3 rounded-2xl border border-os-line bg-os-surface p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-sm font-bold text-os-text">Edit items - {editOrder.orderNo}</h3>
            <div className="space-y-2">
              {editOrder.items.map((it) => (
                <div key={it.id} className="flex items-center justify-between gap-3">
                  <span className="min-w-0 flex-1 truncate text-xs text-os-secondary">
                    {it.name}
                    {it.variantName ? ` - ${it.variantName}` : ""}
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={editQty[it.id] ?? ""}
                    onChange={(e) => setEditQty((prev) => ({ ...prev, [it.id]: e.target.value }))}
                    className="h-8 w-20 rounded-lg border border-os-line bg-os-inset px-2 text-xs text-os-text"
                  />
                </div>
              ))}
            </div>
            <p className="text-[10.5px] text-os-muted">Qty 0 = line remove. Order total dobara calculate hoga.</p>
            <button
              type="button"
              disabled={busyId === editOrder.id}
              onClick={() => void saveEdit()}
              className="w-full rounded-xl bg-os-accent py-2.5 text-xs font-bold text-white disabled:opacity-50"
            >
              {busyId === editOrder.id ? "Saving…" : "Save changes"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

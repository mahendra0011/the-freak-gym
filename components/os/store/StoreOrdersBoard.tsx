"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Clock, Eye, PackageCheck, X } from "lucide-react";
import type { AdminOrderRow } from "@/lib/os/store/member-orders";
import { formatDateTimeIST, formatINR } from "@/lib/os/format";
import { Empty, Panel, Tag } from "@/components/os/owner/OwnerModule";

type Action = "confirm" | "reject" | "request_correction" | "ready" | "complete" | "cancel";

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

  async function act(id: string, action: Action) {
    setError(null);
    let reason = "";
    let pickupCode = "";
    if (action === "reject" || action === "request_correction" || action === "cancel") {
      const label =
        action === "reject" ? "Rejection reason:" : action === "cancel" ? "Cancel reason:" : "Correction note (member ko will show):";
      reason = window.prompt(label) ?? "";
      if (!reason.trim()) return;
    }
    if (action === "complete") {
      pickupCode = window.prompt("Member ka Pickup Code enter:") ?? "";
      if (!pickupCode.trim()) return;
    }
    setBusyId(id);
    try {
      const res = await fetch(`/api/v1/store/orders/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason, pickupCode }),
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
                  {o.status === "payment_submitted" && (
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
    </div>
  );
}

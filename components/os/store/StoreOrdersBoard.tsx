"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Eye, X } from "lucide-react";
import type { MemberOrder } from "@/lib/os/store/orders";
import { formatDateTimeIST, formatINR } from "@/lib/os/format";
import { Empty, Panel, Tag } from "@/components/os/owner/OwnerModule";

export default function StoreOrdersBoard({ orders }: { orders: MemberOrder[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  async function act(id: string, action: "confirm" | "reject" | "request_correction" | "ready" | "complete") {
    setError(null);
    let reason = "";
    let pickupCode = "";
    if (action === "reject" || action === "request_correction") {
      reason = window.prompt(action === "reject" ? "Rejection reason:" : "Correction note (member ko dikhega):") ?? "";
      if (!reason.trim()) return;
    }
    if (action === "complete") {
      pickupCode = window.prompt("Enter member's 4-digit Pickup Code:") ?? "";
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
      if (!res.ok) {
        setError(data.message ?? "Action failed");
      } else {
        router.refresh();
      }
    } catch {
      setError("Network error");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {error && (
        <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300">
          {error}
        </p>
      )}

      {previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewUrl(null)}
        >
          <div className="max-h-[85vh] max-w-lg overflow-auto rounded-2xl border border-os-line bg-os-surface p-3" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={previewUrl} alt="Payment proof" className="max-h-[75vh] w-auto rounded-xl object-contain" />
          </div>
        </div>
      )}

      <Panel title={`Member Store Orders (${orders.length})`}>
        {orders.length === 0 ? (
          <Empty title="Abhi koi member order nahi hai" hint="Member app se koi product buy karega to yahan dikhega." />
        ) : (
          <div className="divide-y divide-os-line/70">
            {orders.map((o) => (
              <div key={o.id} className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-os-text">{o.orderNo}</span>
                    <Tag tone={o.status === "confirmed" || o.status === "completed" || o.status === "ready_for_pickup" ? "ok" : o.status === "rejected" ? "bad" : "warn"}>
                      {o.status.replace(/_/g, " ")}
                    </Tag>
                    <span className="text-xs text-os-muted">{formatDateTimeIST(o.createdAt)}</span>
                  </div>
                  <p className="text-xs text-os-text">
                    <strong>{o.memberName}</strong> ({o.memberPhone ?? "No phone"}) ·{" "}
                    <span className="text-os-accent">{o.productName}</span> × {o.qty} ={" "}
                    <strong>{formatINR(o.totalAmount)}</strong>
                  </p>
                  <p className="text-[11px] text-os-muted">
                    UTR: <span className="font-mono text-os-secondary">{o.utr}</span>
                    {o.invoiceNo ? (
                      <>
                        {" · "}Invoice:{" "}
                        <Link href={`/owner/store/sales/${o.saleId}`} className="text-os-accent hover:underline">
                          {o.invoiceNo}
                        </Link>
                      </>
                    ) : null}
                    {o.rejectReason ? ` · Reason: ${o.rejectReason}` : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewUrl(o.proofUrl)}
                    className="os-btn os-btn-secondary os-btn-sm"
                  >
                    <Eye className="h-3.5 w-3.5" /> Receipt / SS
                  </button>
                  {o.status === "pending_approval" && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === o.id}
                        onClick={() => void act(o.id, "confirm")}
                        className="os-btn os-btn-primary os-btn-sm"
                      >
                        <Check className="h-3.5 w-3.5" /> Confirm
                      </button>
                      <button
                        type="button"
                        disabled={busyId === o.id}
                        onClick={() => void act(o.id, "request_correction")}
                        className="os-btn os-btn-secondary os-btn-sm"
                      >
                        Correction
                      </button>
                      <button
                        type="button"
                        disabled={busyId === o.id}
                        onClick={() => void act(o.id, "reject")}
                        className="os-btn os-btn-sm border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                      >
                        <X className="h-3.5 w-3.5" /> Reject
                      </button>
                    </>
                  )}
                  {o.status === "confirmed" && (
                    <button
                      type="button"
                      disabled={busyId === o.id}
                      onClick={() => void act(o.id, "ready")}
                      className="os-btn os-btn-primary os-btn-sm"
                    >
                      Mark Ready
                    </button>
                  )}
                  {(o.status === "confirmed" || o.status === "ready_for_pickup") && (
                    <button
                      type="button"
                      disabled={busyId === o.id}
                      onClick={() => void act(o.id, "complete")}
                      className="os-btn os-btn-secondary os-btn-sm"
                    >
                      Handover (Code)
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

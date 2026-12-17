"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock, Package, Receipt, ShoppingBag, Upload, X, XCircle } from "lucide-react";

type StoreProduct = {
  id: string;
  name: string;
  description: string | null;
  unit: string;
  mrp: number;
  sellingPrice: number;
  gstPercent: number;
  stock: number;
  categoryName: string | null;
  brandName: string | null;
};

type MemberOrder = {
  id: string;
  orderNo: string;
  productName: string;
  qty: number;
  totalAmount: number;
  utr: string;
  status: "pending_approval" | "need_correction" | "confirmed" | "ready_for_pickup" | "completed" | "rejected";
  pickupCode: string | null;
  rejectReason: string | null;
  invoiceNo: string | null;
  createdAt: string;
};

export default function MemberStorePage() {
  const [items, setItems] = useState<StoreProduct[]>([]);
  const [orders, setOrders] = useState<MemberOrder[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);

  // Buy modal state
  const [buying, setBuying] = useState<StoreProduct | null>(null);
  const [qty, setQty] = useState(1);
  const [utr, setUtr] = useState("");
  const [proofUrl, setProofUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [buyErr, setBuyErr] = useState<string | null>(null);
  const [buyOk, setBuyOk] = useState<string | null>(null);

  async function loadAll(search: string) {
    setLoading(true);
    try {
      const [catRes, ordRes] = await Promise.all([
        fetch(`/api/v1/member/store/catalog?q=${encodeURIComponent(search)}`),
        fetch("/api/v1/member/store/orders"),
      ]);
      if (catRes.ok) {
        const d = (await catRes.json()) as { items?: StoreProduct[] };
        setItems(d.items ?? []);
      }
      if (ordRes.ok) {
        const o = (await ordRes.json()) as { items?: MemberOrder[] };
        setOrders(o.items ?? []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll(q);
  }, [q]);

  async function handleProofUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBuyErr(null);
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("image");
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      setProofUrl(canvas.toDataURL("image/jpeg", 0.8));
    } catch {
      setBuyErr("Screenshot read nahi hua — JPG/PNG upload karo.");
    }
  }

  async function submitOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!buying) return;
    setBuyErr(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/member/store/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: buying.id,
          qty,
          utr,
          proofUrl,
          notes,
        }),
      });
      const data = (await res.json()) as { message?: string; order?: MemberOrder };
      if (!res.ok) {
        setBuyErr(data.message ?? "Order place nahi hua");
      } else {
        setBuyOk(`Order ${data.order?.orderNo ?? ""} submit ho gaya! Admin verify karke confirm karega.`);
        setBuying(null);
        setQty(1);
        setUtr("");
        setProofUrl("");
        setNotes("");
        await loadAll(q);
      }
    } catch {
      setBuyErr("Network error — try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-os-text">Gym Store</h1>
          <p className="text-xs text-os-muted">Supplements, shakers &amp; gear — online order karo aur receipt upload karo.</p>
        </div>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search products…"
          className="h-9 w-full rounded-xl border border-os-line bg-os-inset px-3 text-xs text-os-text sm:w-64"
        />
      </div>

      {buyOk && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300">
          {buyOk}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-os-line bg-os-surface p-8 text-center text-xs text-os-muted">
          Loading store catalog…
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-os-line bg-os-surface p-8 text-center text-xs text-os-muted">
          <ShoppingBag className="mx-auto mb-2 h-8 w-8 text-os-muted/60" />
          No products available right now.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((p) => (
            <div key={p.id} className="flex flex-col justify-between rounded-2xl border border-os-line bg-os-surface p-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-os-accent/10 text-os-accent">
                    <Package className="h-4 w-4" />
                  </span>
                  <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                    In stock ({p.stock} {p.unit})
                  </span>
                </div>
                <h2 className="mt-3 text-sm font-semibold text-os-text">{p.name}</h2>
                <p className="mt-0.5 text-[11px] text-os-muted">
                  {[p.brandName, p.categoryName].filter(Boolean).join(" · ") || "Supplement"}
                </p>
                {p.description && <p className="mt-2 line-clamp-2 text-[11.5px] text-os-secondary">{p.description}</p>}
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-os-line pt-3">
                <div>
                  <span className="text-base font-bold text-os-text">₹{p.sellingPrice}</span>
                  {p.mrp > p.sellingPrice && (
                    <span className="ml-1.5 text-[11px] text-os-muted line-through">₹{p.mrp}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setBuying(p);
                    setQty(1);
                    setBuyErr(null);
                    setBuyOk(null);
                  }}
                  className="rounded-lg bg-os-accent px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-os-accent-strong"
                >
                  Buy Now
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* My Orders */}
      <div className="rounded-2xl border border-os-line bg-os-surface p-4">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-os-text">
          <Receipt className="h-4 w-4 text-os-accent" /> My Orders ({orders.length})
        </h2>
        {orders.length === 0 ? (
          <p className="text-xs text-os-muted">Abhi aapne koi product order nahi kiya hai.</p>
        ) : (
          <div className="divide-y divide-os-line/70 text-xs">
            {orders.map((o) => (
              <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="font-semibold text-os-text">
                    {o.orderNo} · {o.productName} × {o.qty}
                  </p>
                  <p className="text-[11px] text-os-muted">
                    UTR: {o.utr} · {new Date(o.createdAt).toLocaleDateString("en-IN")}
                    {o.invoiceNo ? ` · Invoice: ${o.invoiceNo}` : ""}
                    {o.pickupCode ? ` · Pickup Code: ${o.pickupCode}` : ""}
                    {o.rejectReason ? ` · ${o.rejectReason}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-os-text">₹{o.totalAmount}</span>
                  {o.status === "confirmed" || o.status === "ready_for_pickup" || o.status === "completed" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-400">
                      <CheckCircle2 className="h-3 w-3" /> {o.status.replace(/_/g, " ")}
                    </span>
                  ) : o.status === "rejected" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-rose-400">
                      <XCircle className="h-3 w-3" /> Rejected
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-amber-300">
                      <Clock className="h-3 w-3" /> Pending Approval
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Buy Modal */}
      {buying && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <form
            onSubmit={(e) => void submitOrder(e)}
            className="w-full max-w-md space-y-4 rounded-2xl border border-os-line bg-os-surface p-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-os-text">Buy {buying.name}</h3>
              <button type="button" onClick={() => setBuying(null)} className="text-os-muted hover:text-os-text">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="block">
                <span className="text-os-muted">Quantity (Max {buying.stock})</span>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, buying.stock)}
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
                  className="mt-1 h-9 w-full rounded-lg border border-os-line bg-os-inset px-3 text-os-text"
                />
              </label>
              <div className="flex flex-col justify-end">
                <span className="text-[11px] text-os-muted">Total Payable</span>
                <span className="text-lg font-bold text-os-accent">₹{Math.round(buying.sellingPrice * qty * 100) / 100}</span>
              </div>
            </div>

            <label className="block text-xs">
              <span className="text-os-muted">UPI UTR / Transaction ID *</span>
              <input
                required
                value={utr}
                onChange={(e) => setUtr(e.target.value)}
                placeholder="12-digit UTR number"
                className="mt-1 h-9 w-full rounded-lg border border-os-line bg-os-inset px-3 text-os-text"
              />
            </label>

            <div className="text-xs">
              <span className="mb-1 block text-os-muted">Payment Screenshot / Receipt *</span>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-os-line bg-os-inset px-4 py-3 text-xs font-medium text-os-text hover:border-os-accent/50">
                <Upload className="h-4 w-4 text-os-accent" />
                {proofUrl ? "Screenshot Attached ✓ (Change)" : "Upload Payment Screenshot"}
                <input type="file" accept="image/*" onChange={handleProofUpload} className="hidden" />
              </label>
            </div>

            <label className="block text-xs">
              <span className="text-os-muted">Note (optional)</span>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Flavour / pickup note"
                className="mt-1 h-9 w-full rounded-lg border border-os-line bg-os-inset px-3 text-os-text"
              />
            </label>

            {buyErr && <p className="text-xs text-rose-400">{buyErr}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-os-accent py-2.5 text-xs font-bold text-white transition hover:bg-os-accent-strong disabled:opacity-50"
            >
              {submitting ? "Submitting…" : "Submit Order & Proof"}
            </button>
          </form>
        </div>
      )}

      <div>
        <Link href="/member/dashboard" className="text-xs font-semibold text-os-accent hover:underline">
          ← Back to Dashboard
        </Link>
      </div>
    </div>
  );
}

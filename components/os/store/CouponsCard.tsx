"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { deleteStoreCouponAction, saveStoreCouponAction } from "@/app/actions/store";
import type { CouponRow } from "@/lib/os/store/coupons";

export default function CouponsCard({ coupons }: { coupons: CouponRow[] }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [type, setType] = useState<"percent" | "amount">("percent");
  const [value, setValue] = useState("");
  const [minOrder, setMinOrder] = useState("");
  const [maxDiscount, setMaxDiscount] = useState("");
  const [usageLimit, setUsageLimit] = useState("");

  async function add() {
    setBusy(true);
    setError(null);
    const res = await saveStoreCouponAction({
      code,
      discountType: type,
      value: Number(value),
      minOrderAmount: Number(minOrder || 0),
      maxDiscount: maxDiscount ? Number(maxDiscount) : null,
      usageLimit: usageLimit ? Number(usageLimit) : null,
      active: true,
    });
    if (res.ok) {
      setCode("");
      setValue("");
      setMinOrder("");
      setMaxDiscount("");
      setUsageLimit("");
    } else {
      setError(res.error);
    }
    setBusy(false);
  }

  async function toggle(c: CouponRow) {
    setBusy(true);
    setError(null);
    const res = await saveStoreCouponAction({
      id: c.id,
      code: c.code,
      discountType: c.discountType,
      value: c.value,
      minOrderAmount: c.minOrderAmount,
      maxDiscount: c.maxDiscount,
      usageLimit: c.usageLimit,
      active: !c.active,
    });
    if (!res.ok) setError(res.error);
    setBusy(false);
  }

  async function remove(c: CouponRow) {
    if (!window.confirm(`Delete coupon ${c.code}?`)) return;
    setBusy(true);
    setError(null);
    const res = await deleteStoreCouponAction(c.id);
    if (!res.ok) setError(res.error);
    setBusy(false);
  }

  const inputCls =
    "mt-1 h-9 w-full rounded-lg border border-os-line bg-os-inset px-3 text-xs text-os-text";

  return (
    <div className="rounded-2xl border border-os-line bg-os-surface p-4">
      <p className="text-sm font-semibold text-os-text">Coupons</p>
      <p className="text-[11px] text-os-muted">Member online orders par discount codes.</p>

      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
        <label className="block text-[11px] text-os-muted">
          Code
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="WELCOME10" className={inputCls} />
        </label>
        <label className="block text-[11px] text-os-muted">
          Type
          <select value={type} onChange={(e) => setType(e.target.value === "amount" ? "amount" : "percent")} className={inputCls}>
            <option value="percent">Percent %</option>
            <option value="amount">Amount ₹</option>
          </select>
        </label>
        <label className="block text-[11px] text-os-muted">
          Value
          <input type="number" value={value} onChange={(e) => setValue(e.target.value)} className={inputCls} />
        </label>
        <label className="block text-[11px] text-os-muted">
          Min order ₹
          <input type="number" value={minOrder} onChange={(e) => setMinOrder(e.target.value)} className={inputCls} />
        </label>
        <label className="block text-[11px] text-os-muted">
          Max discount ₹
          <input type="number" value={maxDiscount} onChange={(e) => setMaxDiscount(e.target.value)} className={inputCls} />
        </label>
        <label className="block text-[11px] text-os-muted">
          Usage limit
          <input type="number" value={usageLimit} onChange={(e) => setUsageLimit(e.target.value)} className={inputCls} />
        </label>
      </div>
      {error && <p className="mt-2 text-xs text-os-danger">{error}</p>}
      <button
        type="button"
        onClick={() => void add()}
        disabled={busy || !code.trim() || !(Number(value) > 0)}
        className="mt-3 rounded-lg bg-os-accent px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50"
      >
        {busy ? "Working…" : "Add coupon"}
      </button>

      {coupons.length > 0 && (
        <div className="mt-4 divide-y divide-os-line/70 border-t border-os-line">
          {coupons.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <p className="text-xs font-semibold text-os-text">
                  <span className="font-mono">{c.code}</span> · {c.discountType === "percent" ? `${c.value}%` : `₹${c.value}`}
                  {c.maxDiscount ? ` (max ₹${c.maxDiscount})` : ""}
                </p>
                <p className="text-[10.5px] text-os-muted">
                  Min order ₹{c.minOrderAmount} · Used {c.usedCount}
                  {c.usageLimit ? `/${c.usageLimit}` : ""}
                  {c.endsAt ? ` · till ${c.endsAt.slice(0, 10)}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void toggle(c)}
                  disabled={busy}
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${c.active ? "bg-emerald-500/15 text-emerald-400" : "bg-os-inset text-os-muted"}`}
                >
                  {c.active ? "Active" : "Inactive"}
                </button>
                <button type="button" onClick={() => void remove(c)} disabled={busy} className="rounded-lg border border-os-danger/30 p-1.5 text-os-danger">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

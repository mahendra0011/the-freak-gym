"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Layers, Plus, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDateIST, formatINR } from "@/lib/os/format";
import { createAddonAction, createCouponAction } from "@/app/actions/plans";
import type { AddonRow, CouponRow } from "@/lib/os/plans";

const SELECT_CLASS =
  "flex h-10 w-full rounded-lg border border-input bg-secondary/60 px-3.5 py-2 text-sm text-foreground transition-colors focus:border-primary focus:bg-secondary focus-visible:outline-none";

export default function ExtrasManager({
  addons,
  coupons,
}: {
  addons: AddonRow[];
  coupons: CouponRow[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const [addonName, setAddonName] = useState("");
  const [addonPrice, setAddonPrice] = useState("300");
  const [addonRecurring, setAddonRecurring] = useState(false);

  const [code, setCode] = useState("");
  const [ctype, setCtype] = useState<"percent" | "flat" | "free_days">("percent");
  const [cvalue, setCvalue] = useState("10");
  const [cvalid, setCvalid] = useState("");

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) => {
    setError(null);
    startTransition(async () => {
      const res = await fn();
      if (res.ok) router.refresh();
      else setError(res.error ?? "Save failed. Please try again");
    });
  };

  return (
    <div className="mt-5 grid gap-4 lg:grid-cols-2">
      <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
        <h2 className="flex items-center gap-2 font-accent text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
          <Layers className="h-4 w-4 text-[#0a8cff]" /> Add-on services ({addons.length})
        </h2>
        <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_110px_auto]">
          <Input value={addonName} onChange={(e) => setAddonName(e.target.value)} placeholder="Locker / Steam / Diet consult" />
          <Input type="number" min={0} value={addonPrice} onChange={(e) => setAddonPrice(e.target.value)} placeholder="₹" />
          <Button
            onClick={() =>
              run(() =>
                createAddonAction({ name: addonName, price: Number(addonPrice), recurring: addonRecurring })
              )
            }
            disabled={pending || !addonName.trim()}
          >
            <Plus className="h-4 w-4" /> Add
          </Button>
        </div>
        <label className="mt-2 flex items-center gap-2 text-[11px] text-white/45">
          <input type="checkbox" checked={addonRecurring} onChange={(e) => setAddonRecurring(e.target.checked)} className="h-3.5 w-3.5 accent-[#0a8cff]" />
          Recurring (every month)
        </label>
        <ul className="mt-4 space-y-1.5">
          {addons.length === 0 ? (
            <li className="text-[12px] text-white/30">No add-ons yet.</li>
          ) : (
            addons.map((a) => (
              <li key={a.id} className="flex items-center justify-between rounded-lg border border-white/[0.06] px-3 py-2 text-[12px]">
                <span className="font-medium text-white">{a.name}</span>
                <span className="text-white/45 tabular-nums">
                  {formatINR(Number(a.price))}{a.recurring ? "/mo" : ""}
                </span>
              </li>
            ))
          )}
        </ul>
      </div>

      <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
        <h2 className="flex items-center gap-2 font-accent text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
          <Ticket className="h-4 w-4 text-[#0a8cff]" /> Coupons ({coupons.length})
        </h2>
        <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_130px_90px_auto]">
          <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="DIWALI20" />
          <select value={ctype} onChange={(e) => setCtype(e.target.value as typeof ctype)} className={SELECT_CLASS}>
            <option value="percent">% off</option>
            <option value="flat">Flat ₹</option>
            <option value="free_days">Free days</option>
          </select>
          <Input type="number" min={0} value={cvalue} onChange={(e) => setCvalue(e.target.value)} />
          <Button
            onClick={() =>
              run(() =>
                createCouponAction({ code, type: ctype, value: Number(cvalue), validTo: cvalid || undefined })
              )
            }
            disabled={pending || !code.trim()}
          >
            <Plus className="h-4 w-4" /> Add
          </Button>
        </div>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <div>
            <Label htmlFor="cp-valid">Valid till</Label>
            <Input id="cp-valid" type="date" value={cvalid} onChange={(e) => setCvalid(e.target.value)} />
          </div>
        </div>
        <ul className="mt-4 space-y-1.5">
          {coupons.length === 0 ? (
            <li className="text-[12px] text-white/30">No coupons yet. Create a festival offer.</li>
          ) : (
            coupons.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-white/[0.06] px-3 py-2 text-[12px]">
                <span className="font-mono font-bold text-white">{c.code}</span>
                <span className="rounded border border-[#0a8cff]/25 bg-[#0a8cff]/10 px-1.5 py-0.5 text-[10px] text-[#7cc4ff]">
                  {c.type === "percent" ? `${Number(c.value)}% off` : c.type === "flat" ? `${formatINR(Number(c.value))} off` : `${Number(c.value)} free days`}
                </span>
                <span className="ml-auto text-[10px] text-white/35 tabular-nums">
                  {c.validTo ? `till ${formatDateIST(c.validTo)}` : "no expiry"}
                </span>
              </li>
            ))
          )}
        </ul>
      </div>

      {error && (
        <p className="rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-[11px] text-[#ff8a8a] lg:col-span-2">{error}</p>
      )}
      <div className="sr-only"><Label htmlFor="addon-name">Service name</Label></div>
    </div>
  );
}

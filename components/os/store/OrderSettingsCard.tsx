"use client";

import { useState } from "react";
import { updateStoreSettingsAction } from "@/app/actions/store";

/** Admin: member-order reservation timeout + pickup instructions. */
export default function OrderSettingsCard({
  reserveMinutes,
  pickupInstructions,
  canEdit,
}: {
  reserveMinutes: number;
  pickupInstructions: string;
  canEdit: boolean;
}) {
  const [minutes, setMinutes] = useState(String(reserveMinutes ?? 45));
  const [instructions, setInstructions] = useState(pickupInstructions ?? "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setErr(null);
    setMsg(null);
    const res = await updateStoreSettingsAction({
      orderReserveMinutes: Math.max(5, Math.min(1440, Number(minutes) || 45)),
      orderPickupInstructions: instructions,
    });
    if (res.ok) setMsg("Order settings saved.");
    else setErr(res.error);
    setBusy(false);
  }

  return (
    <div className="rounded-2xl border border-os-line bg-os-surface p-4">
      <p className="text-sm font-semibold text-os-text">Order settings</p>
      <p className="text-[11px] text-os-muted">
        Reservation timeout ke baad unpaid order auto-cancel ho jaata hai. Pickup instructions member ke payment screen par dikhti hain.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block text-xs">
          <span className="text-os-muted">Reservation timeout (minutes)</span>
          <input
            type="number"
            min={5}
            max={1440}
            value={minutes}
            onChange={(e) => setMinutes(e.target.value)}
            disabled={!canEdit}
            className="mt-1 h-9 w-full rounded-lg border border-os-line bg-os-inset px-3 text-os-text disabled:opacity-50"
          />
        </label>
        <label className="block text-xs">
          <span className="text-os-muted">Pickup instructions (shown to member)</span>
          <input
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            disabled={!canEdit}
            placeholder="e.g. Reception se pickup karo, 10 AM - 9 PM"
            className="mt-1 h-9 w-full rounded-lg border border-os-line bg-os-inset px-3 text-os-text disabled:opacity-50"
          />
        </label>
      </div>
      {err && <p className="mt-2 text-xs text-os-danger">{err}</p>}
      {msg && <p className="mt-2 text-xs text-os-success">{msg}</p>}
      {canEdit && (
        <button
          type="button"
          onClick={() => void save()}
          disabled={busy}
          className="mt-3 rounded-lg bg-os-accent px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50"
        >
          {busy ? "Saving…" : "Save order settings"}
        </button>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, MapPin } from "lucide-react";

export default function OneTapCheckInButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  function handleCheckIn() {
    setErr(null);
    if (!("geolocation" in navigator)) {
      setErr("Location not supported on this device.");
      return;
    }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch("/api/v1/member/checkin", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            }),
          });
          const data = (await res.json()) as { message?: string };
          if (!res.ok) {
            setErr(data.message ?? "Check-in failed");
          } else {
            setDone(true);
            router.refresh();
          }
        } catch {
          setErr("Network error — try again.");
        } finally {
          setBusy(false);
        }
      },
      () => {
        setBusy(false);
        setErr("Please allow location permission to check in.");
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  }

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={handleCheckIn}
        disabled={busy || done}
        className={`group relative inline-flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl px-4 py-3 text-xs font-bold transition-all active:scale-[0.98] ${
          done
            ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
            : "bg-gradient-to-r from-[#0a8cff] to-[#0070d6] text-white shadow-[0_6px_24px_rgba(10,140,255,0.4)] hover:shadow-[0_8px_28px_rgba(10,140,255,0.55)]"
        }`}
      >
        {!done && !busy && (
          <span className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
        )}
        {busy ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Verifying Location…</span>
          </>
        ) : done ? (
          <>
            <CheckCircle2 className="h-4 w-4" />
            <span>Checked In Today ✓</span>
          </>
        ) : (
          <>
            <MapPin className="h-4 w-4 animate-pulse" />
            <span>1-Tap Location Check-In</span>
          </>
        )}
      </button>
      {err && <p className="text-[11px] text-rose-400">{err}</p>}
    </div>
  );
}

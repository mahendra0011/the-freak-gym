"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import jsQR from "jsqr";
import { Camera, CheckCircle2, KeyRound, MapPin, ScanLine, X } from "lucide-react";
import { memberGateCheckInAction } from "@/app/actions/memberGate";

/**
 * Member-side gate QR scanner:
 * scan the gym's rotating gate QR → PIN from the QR is shown → member types
 * it back → app sends token + PIN + current location to the server.
 * The server checks signature, daily PIN and the gym geo-fence, so a QR
 * screenshot forwarded to someone at home cannot check them in.
 */
export default function GateScanner() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);

  const [scanning, setScanning] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [scannedPin, setScannedPin] = useState<string | null>(null);
  const [typedPin, setTypedPin] = useState("");
  const [pasteToken, setPasteToken] = useState("");
  const [manualLat, setManualLat] = useState("");
  const [manualLng, setManualLng] = useState("");
  const [showManualCoords, setShowManualCoords] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const stopScan = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setScanning(false);
  }, []);

  useEffect(
    () => () => {
      cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    },
    []
  );

  const acceptToken = (raw: string) => {
    const value = raw.trim();
    const parts = value.split(".");
    if (parts.length !== 5 || parts[0] !== "FGATE1" || !/^\d{6}$/.test(parts[2] ?? "")) {
      setResult({ ok: false, text: "This does not look like the gym gate QR. Scan the QR shown at reception." });
      return;
    }
    stopScan();
    setToken(value);
    setScannedPin(parts[2]);
    setTypedPin("");
    setResult(null);
    setCamError(null);
  };

  const startScan = async () => {
    setCamError(null);
    setResult(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamError("Camera is not available in this browser. Paste the gate token below instead.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setScanning(true);
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => undefined);
      }
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      const tick = () => {
        if (!streamRef.current) return;
        const v = videoRef.current;
        if (v && v.readyState >= 2 && v.videoWidth > 0 && ctx) {
          const scale = Math.min(1, 640 / v.videoWidth);
          canvas.width = Math.round(v.videoWidth * scale);
          canvas.height = Math.round(v.videoHeight * scale);
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(img.data, img.width, img.height, {
            inversionAttempts: "attemptBoth",
          });
          if (code?.data) {
            acceptToken(code.data);
            return;
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setCamError("Camera permission denied. Allow camera access, or paste the gate token below.");
      setScanning(false);
    }
  };

  const submit = (lat: number, lng: number) => {
    if (!token) return;
    startTransition(async () => {
      const res = await memberGateCheckInAction({ token, pin: typedPin.trim(), lat, lng });
      if (res.ok) {
        setResult({ ok: true, text: "Checked in ✓ Welcome to THE FREAK GYM!" });
        setToken(null);
        setScannedPin(null);
        setTypedPin("");
      } else {
        setResult({ ok: false, text: res.error ?? "Check-in failed. Please try again" });
      }
    });
  };

  const submitWithLocation = () => {
    if (showManualCoords) {
      const lat = Number(manualLat);
      const lng = Number(manualLng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        setResult({ ok: false, text: "Enter valid latitude and longitude." });
        return;
      }
      submit(lat, lng);
      return;
    }
    if (!("geolocation" in navigator)) {
      setShowManualCoords(true);
      setResult({ ok: false, text: "Location is not available on this device. Enter coordinates manually below." });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => submit(pos.coords.latitude, pos.coords.longitude),
      () => {
        setShowManualCoords(true);
        setResult({
          ok: false,
          text: "Location permission was denied. Gate QR check-in works only inside the gym — allow location, or enter coordinates manually.",
        });
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  const reset = () => {
    stopScan();
    setToken(null);
    setScannedPin(null);
    setTypedPin("");
    setPasteToken("");
    setResult(null);
    setCamError(null);
  };

  return (
    <div className="space-y-4">
      <video
        ref={videoRef}
        playsInline
        muted
        className={`w-full rounded-2xl border border-white/10 ${scanning ? "block" : "hidden"}`}
      />
      {scanning && (
        <p className="flex items-center justify-between text-[12px] text-white/50">
          Point the camera at the gate QR…
          <button type="button" onClick={stopScan} className="inline-flex items-center gap-1 font-semibold text-white/70 hover:text-white">
            <X className="h-3.5 w-3.5" /> Cancel
          </button>
        </p>
      )}
      {camError && (
        <p className="rounded-lg border border-amber-400/30 bg-amber-400/10 px-3.5 py-2.5 text-[12px] text-amber-200">{camError}</p>
      )}

      {!token && !result?.ok && (
        <>
          <button
            type="button"
            onClick={startScan}
            disabled={scanning}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-os-accent text-sm font-semibold text-white transition hover:bg-os-accent-strong disabled:opacity-60"
          >
            <Camera className="h-4 w-4" /> Scan gate QR
          </button>
          <div>
            <label className="text-[11px] font-medium text-white/50">Or paste gate token</label>
            <div className="mt-1.5 flex gap-2">
              <input
                value={pasteToken}
                onChange={(e) => setPasteToken(e.target.value)}
                placeholder="FGATE1.…"
                className="h-10 min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 font-mono text-[11px] text-white placeholder:text-white/30 focus:border-[#0a8cff]/50 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => acceptToken(pasteToken)}
                disabled={!pasteToken.trim()}
                className="inline-flex h-10 items-center rounded-lg border border-white/10 px-3.5 text-[12px] font-semibold text-white/80 transition hover:bg-white/[0.06] disabled:opacity-50"
              >
                Use token
              </button>
            </div>
          </div>
        </>
      )}

      {token && scannedPin && (
        <div className="rounded-2xl border border-os-line bg-os-surface p-5">
          <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-os-muted uppercase">
            <ScanLine className="h-3.5 w-3.5 text-os-accent" /> PIN from gate QR
          </p>
          <p className="mt-1 font-mono text-[30px] font-bold tracking-[0.3em] text-os-text">{scannedPin}</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-os-muted">
            Enter this PIN below to finish check-in. It only works at the gym (location
            check) and the QR changes every minute.
          </p>

          <label className="mt-4 block text-[11px] font-medium text-white/50" htmlFor="gate-pin">
            Enter the PIN
          </label>
          <input
            id="gate-pin"
            value={typedPin}
            onChange={(e) => setTypedPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
            inputMode="numeric"
            placeholder="6-digit PIN"
            className="mt-1.5 h-12 w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 text-center font-mono text-lg tracking-[0.3em] text-white placeholder:text-white/25 focus:border-[#0a8cff]/50 focus:outline-none"
          />

          {showManualCoords && (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <input
                value={manualLat}
                onChange={(e) => setManualLat(e.target.value)}
                placeholder="Latitude"
                inputMode="decimal"
                className="h-10 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 font-mono text-[12px] text-white placeholder:text-white/30 focus:border-[#0a8cff]/50 focus:outline-none"
              />
              <input
                value={manualLng}
                onChange={(e) => setManualLng(e.target.value)}
                placeholder="Longitude"
                inputMode="decimal"
                className="h-10 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 font-mono text-[12px] text-white placeholder:text-white/30 focus:border-[#0a8cff]/50 focus:outline-none"
              />
            </div>
          )}

          <button
            type="button"
            onClick={submitWithLocation}
            disabled={pending || typedPin.length !== 6}
            className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-os-accent text-sm font-semibold text-white transition hover:bg-os-accent-strong disabled:opacity-50"
          >
            <MapPin className="h-4 w-4" /> {pending ? "Checking in…" : "Check in at gate"}
          </button>
          <button
            type="button"
            onClick={reset}
            className="mt-2 h-9 w-full text-[12px] font-medium text-white/50 transition hover:text-white"
          >
            Scan a different QR
          </button>
        </div>
      )}

      {result && (
        <div
          className={
            result.ok
              ? "flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-[13px] text-emerald-200"
              : "rounded-xl border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 p-4 text-[13px] text-[#ff8a8a]"
          }
        >
          {result.ok && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}
          <span>{result.text}</span>
        </div>
      )}

      {!token && result?.ok && (
        <button
          type="button"
          onClick={reset}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 px-4 text-[12px] font-semibold text-white/80 transition hover:bg-white/[0.06]"
        >
          <KeyRound className="h-3.5 w-3.5" /> Scan again
        </button>
      )}
    </div>
  );
}

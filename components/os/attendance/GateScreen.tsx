"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";
import {
  ArrowLeft,
  Ban,
  Camera,
  CheckCircle2,
  CreditCard,
  KeyRound,
  QrCode,
  ScanLine,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDateIST, formatINR } from "@/lib/os/format";
import {
  gateAllowAction,
  gateCardAction,
  gateLookupAction,
  gatePinAction,
  verifyGateQrAction,
  type GateResult,
} from "@/app/actions/gate";
import type { MemberOption } from "@/lib/os/attendance";
import { cn } from "@/lib/utils";

function beep(ok: boolean) {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.frequency.value = ok ? 880 : 180;
    gain.gain.value = 0.12;
    osc.start();
    osc.stop(ctx.currentTime + (ok ? 0.18 : 0.35));
  } catch {
    // sound unavailable (autoplay policy) — visual feedback is enough
  }
}

export default function GateScreen({
  memberOptions,
  insideCount,
  methods = { qr: true, manual: true, card: false, pin: false, gateQr: true },
  gateQrInitial = null,
}: {
  memberOptions: MemberOption[];
  insideCount: number;
  methods?: { qr: boolean; manual: boolean; card: boolean; pin: boolean; gateQr: boolean };
  gateQrInitial?: { pin: string; qrDataUrl: string; secondsLeft: number } | null;
}) {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [cardNo, setCardNo] = useState("");
  const [pinCode, setPinCode] = useState("");
  const [pinValue, setPinValue] = useState("");
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<GateResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [allowedNow, setAllowedNow] = useState(false);
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return memberOptions
      .filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          (m.phone ?? "").includes(q) ||
          m.memberCode.toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [query, memberOptions]);

  const show = (res: GateResult) => {
    setResult(res);
    setAllowedNow(false);
    // Surface verify/lookup failures (expired QR etc.) instead of silently
    // returning to the "Waiting for scan" panel.
    setError(res.ok ? null : res.error);
    if (res.ok) beep(res.decision !== "deny");
    else beep(false);
  };

  const verify = (tok?: string) => {
    const value = (tok ?? token).trim();
    if (!value) return;
    setError(null);
    startTransition(async () => {
      const res = await verifyGateQrAction(value);
      show(res);
      inputRef.current?.focus();
    });
  };

  /* Camera QR scan (open-source jsQR): decode frames until a token is found. */
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const [scanning, setScanning] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);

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

  const startScan = async () => {
    setCamError(null);
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamError("Camera is not available in this browser. Use a USB scanner or manual search.");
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
            inversionAttempts: "dontInvert",
          });
          if (code?.data) {
            const tok = code.data.trim();
            stopScan();
            setToken(tok);
            verify(tok);
            return;
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setCamError(
        "Camera permission denied or camera unavailable. Allow camera access, or use the USB scanner / manual search."
      );
      setScanning(false);
    }
  };

  /* Gate QR (member self check-in): rotating payload refreshed from the API. */
  const [gateQr, setGateQr] = useState(gateQrInitial);
  useEffect(() => {
    if (!methods.gateQr) return;
    let cancelled = false;
    const refresh = async () => {
      try {
        const res = await fetch("/api/v1/attendance/gate-qr");
        if (!res.ok) return;
        const json = (await res.json()) as { data?: { pin: string; qrDataUrl: string; secondsLeft: number } };
        if (!cancelled && json.data) setGateQr(json.data);
      } catch {
        // keep the last QR; the next tick retries
      }
    };
    const timer = window.setInterval(refresh, 25000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [methods.gateQr]);

  const lookup = (memberId: string) => {
    setError(null);
    startTransition(async () => {
      show(await gateLookupAction(memberId));
    });
  };

  const verifyCard = () => {
    if (!cardNo.trim()) return;
    setError(null);
    startTransition(async () => {
      const res = await gateCardAction(cardNo);
      show(res);
      if (res.ok) setCardNo("");
    });
  };

  const verifyPin = () => {
    if (!pinCode.trim() || !pinValue.trim()) return;
    setError(null);
    startTransition(async () => {
      const res = await gatePinAction(pinCode, pinValue);
      show(res);
      if (res.ok) {
        setPinCode("");
        setPinValue("");
      }
    });
  };

  const allow = () => {
    if (!result?.ok) return;
    setError(null);
    startTransition(async () => {
      const res = await gateAllowAction(result.member.id, result.method);
      if (res.ok) {
        setAllowedNow(true);
        setResult(null);
        setToken("");
        router.refresh();
      } else setError(res.error ?? "Check-in failed");
    });
  };

  const m = result?.ok ? result.member : null;
  const decision = result?.ok ? result.decision : null;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-accent text-[10px] font-bold tracking-[0.22em] text-[#0a8cff] uppercase">
            Reception · Gate
          </p>
          <h1 className="mt-1 text-[26px] font-semibold tracking-[-0.03em] sm:text-4xl">Entry Screen</h1>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-[#00e676]/25 bg-[#00e676]/10 px-3 py-1.5 text-[11px] font-semibold text-[#7dffb8] tabular-nums">
            Inside now: {insideCount}
          </span>
          <Link
            href="/owner/attendance"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-[11px] text-white/60 transition hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Attendance
          </Link>
        </div>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-5">
        {/* Scan panel */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#0a0e13] p-5 lg:col-span-2">
          <div className="flex items-center gap-2">
            <ScanLine className="h-5 w-5 text-[#0a8cff]" />
            <h2 className="text-[16px] font-semibold tracking-[-0.02em]">Scan QR</h2>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-white/40">
            Scan the member&apos;s QR with this device&apos;s camera or a USB scanner at
            this counter — paste is disabled so a token sent from home cannot be entered
            here. Tokens rotate every 30 seconds and only exist while the member is at
            the gym.
          </p>

          {methods.qr ? (
            <>
          <div className="mt-4 flex gap-2">
            <Input
              ref={inputRef}
              value={token}
              onChange={(e) => setToken(e.target.value)}
              onPaste={(e) => e.preventDefault()}
              onKeyDown={(e) => e.key === "Enter" && verify()}
              placeholder="Scan QR token…"
              autoFocus
              className="font-mono text-[11px]"
            />
            <Button onClick={() => verify()} disabled={pending || !token.trim()}>
              <QrCode className="h-4 w-4" /> Verify
            </Button>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={scanning ? stopScan : startScan}
            >
              {scanning ? (
                <>
                  <X className="h-3.5 w-3.5" /> Stop camera
                </>
              ) : (
                <>
                  <Camera className="h-3.5 w-3.5" /> Scan with camera
                </>
              )}
            </Button>
          </div>
          <video
            ref={videoRef}
            playsInline
            muted
            className={`mt-3 w-full rounded-xl border border-white/10 ${scanning ? "block" : "hidden"}`}
          />
          {scanning && (
            <p className="mt-1.5 text-[11px] text-white/40">
              Point the camera at the member&apos;s QR code…
            </p>
          )}
          {camError && (
            <p className="mt-2 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-[11px] text-amber-300">
              {camError}
            </p>
          )}
            </>
          ) : (
            <p className="mt-4 rounded-lg border border-white/[0.08] bg-white/[0.02] px-3.5 py-3 text-[11px] leading-relaxed text-white/45">
              QR check-in is turned off in Settings. Use manual search below to check
              members in.
            </p>
          )}

          {methods.manual && (
            <>
          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-white/[0.08]" />
            <span className="text-[10px] tracking-wide text-white/30 uppercase">or manual search</span>
            <span className="h-px flex-1 bg-white/[0.08]" />
          </div>

          <label className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-white/30" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              type="search"
              placeholder="Name, phone or member ID…"
              className="h-9 w-full rounded-lg border border-white/[0.08] bg-white/[0.03] pl-9 pr-3 text-[13px] text-white placeholder:text-white/30 focus:border-[#0a8cff]/50 focus:outline-none"
            />
          </label>

          <div className="mt-3 space-y-1.5">
            {matches.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => lookup(opt.id)}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/[0.06] px-3 py-2 text-left transition hover:border-[#0a8cff]/40"
              >
                <span>
                  <span className="block text-[12px] font-semibold text-white">{opt.name}</span>
                  <span className="block text-[10px] text-white/35">
                    {opt.memberCode}
                    {opt.phone ? ` · +91 ${opt.phone}` : ""}
                  </span>
                </span>
                <QrCode className="h-4 w-4 shrink-0 text-white/30" />
              </button>
            ))}
          </div>
            </>
          )}

          {methods.card && (
            <div className="mt-5">
              <div className="flex items-center gap-3">
                <span className="h-px flex-1 bg-white/[0.08]" />
                <span className="text-[10px] tracking-wide text-white/30 uppercase">RFID card</span>
                <span className="h-px flex-1 bg-white/[0.08]" />
              </div>
              <div className="mt-3 flex gap-2">
                <Input
                  value={cardNo}
                  onChange={(e) => setCardNo(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && verifyCard()}
                  placeholder="Tap card on reader…"
                  className="font-mono text-[11px]"
                />
                <Button onClick={verifyCard} disabled={pending || !cardNo.trim()}>
                  <CreditCard className="h-4 w-4" /> Verify
                </Button>
              </div>
              <p className="mt-1.5 text-[10px] text-white/30">
                USB readers type the card number automatically; press Enter or Verify.
              </p>
            </div>
          )}

          {methods.pin && (
            <div className="mt-5">
              <div className="flex items-center gap-3">
                <span className="h-px flex-1 bg-white/[0.08]" />
                <span className="text-[10px] tracking-wide text-white/30 uppercase">PIN check-in</span>
                <span className="h-px flex-1 bg-white/[0.08]" />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <input
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value)}
                  placeholder="Member ID (FRK-0001)"
                  className="h-9 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 font-mono text-[12px] text-white placeholder:text-white/30 focus:border-[#0a8cff]/50 focus:outline-none"
                />
                <input
                  value={pinValue}
                  onChange={(e) => setPinValue(e.target.value.replace(/\D/g, ""))}
                  onKeyDown={(e) => e.key === "Enter" && verifyPin()}
                  placeholder="PIN"
                  inputMode="numeric"
                  type="password"
                  autoComplete="off"
                  className="h-9 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 font-mono text-[12px] text-white placeholder:text-white/30 focus:border-[#0a8cff]/50 focus:outline-none"
                />
              </div>
              <Button className="mt-2 w-full" onClick={verifyPin} disabled={pending || !pinCode.trim() || !pinValue.trim()}>
                <KeyRound className="h-4 w-4" /> Verify PIN
              </Button>
              <p className="mt-1.5 text-[10px] text-white/30">
                Wrong PINs lock after the limit set in Settings.
              </p>
            </div>
          )}

          {methods.gateQr && gateQr && (
            <div className="mt-5 rounded-xl border border-[#0a8cff]/25 bg-[#0a8cff]/5 p-4 text-center">
              <p className="text-[10px] font-bold tracking-[0.18em] text-[#7cc4ff] uppercase">
                Gate QR — member scan
              </p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={gateQr.qrDataUrl}
                alt="Gate QR code for member app scan"
                className="mx-auto mt-3 h-[180px] w-[180px] rounded-lg bg-white p-1.5"
              />
              <p className="mt-2 text-[10px] tracking-wide text-white/40 uppercase">
                Today&apos;s PIN (changes daily, QR every minute)
              </p>
              <p className="font-mono text-[26px] font-bold tracking-[0.35em] text-white">
                {gateQr.pin}
              </p>
              <p className="mx-auto mt-1 max-w-[280px] text-[10.5px] leading-relaxed text-white/40">
                Members scan this with the app&apos;s Scan page and enter the PIN. Forwarded
                screenshots stop working after a minute and outside the gym.
              </p>
            </div>
          )}

          {error && (
            <p className="mt-4 rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-[11px] text-[#ff8a8a]">
              {error}
            </p>
          )}
          {allowedNow && (
            <p className="mt-4 flex items-center gap-2 rounded-lg border border-[#00e676]/25 bg-[#00e676]/10 px-3 py-2 text-[11px] text-[#7dffb8]">
              <CheckCircle2 className="h-4 w-4" /> Check-in recorded. Welcome!
            </p>
          )}
        </div>

        {/* Result panel */}
        <div
          className={cn(
            "flex min-h-[380px] flex-col items-center justify-center rounded-2xl border p-6 text-center transition-colors lg:col-span-3",
            !m && "border-dashed border-white/[0.12] bg-white/[0.015]",
            decision === "allow" && "border-[#00e676]/40 bg-[#00e676]/[0.07]",
            decision === "warn" && "border-amber-400/40 bg-amber-400/[0.07]",
            decision === "deny" && "border-[#ff4d4d]/40 bg-[#ff4d4d]/[0.07]"
          )}
        >
          {!m ? (
            <>
              <QrCode className="h-10 w-10 text-white/20" />
              <p className="mt-3 text-[16px] font-semibold tracking-[-0.02em] text-white/50">Waiting for scan…</p>
              <p className="mt-1 max-w-xs text-[11px] leading-relaxed text-white/30">
                Scan the member's QR or search manually in the left panel.
              </p>
            </>
          ) : (
            <>
              {m.photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={m.photoUrl}
                  alt={m.name}
                  className={cn(
                    "h-40 w-40 rounded-2xl border-2 object-cover shadow-2xl",
                    decision === "allow" && "border-[#00e676]/60",
                    decision === "warn" && "border-amber-400/60",
                    decision === "deny" && "border-[#ff4d4d]/60",
                    !decision && "border-white/20"
                  )}
                />
              ) : (
                <span
                  className={cn(
                    "flex h-40 w-40 items-center justify-center rounded-2xl border-2 bg-white/[0.04] text-4xl font-bold tracking-tight text-white/75",
                    decision === "allow" && "border-[#00e676]/50",
                    decision === "warn" && "border-amber-400/50",
                    decision === "deny" && "border-[#ff4d4d]/50",
                    !decision && "border-white/15"
                  )}
                >
                  {m.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}
                </span>
              )}
              <h2 className="mt-4 text-[26px] font-semibold tracking-[-0.03em]">{m.name}</h2>
              <p className="mt-1 text-[12px] text-white/45">
                {m.memberCode}
                {m.phone ? ` · +91 ${m.phone}` : ""}
              </p>

              <div
                className={cn(
                  "mt-4 inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-[12px] font-bold tracking-wide uppercase",
                  decision === "allow" && "border-[#00e676]/40 bg-[#00e676]/15 text-[#7dffb8]",
                  decision === "warn" && "border-amber-400/40 bg-amber-400/15 text-amber-300",
                  decision === "deny" && "border-[#ff4d4d]/40 bg-[#ff4d4d]/15 text-[#ff8a8a]"
                )}
              >
                {decision === "allow" ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : decision === "warn" ? (
                  <ShieldAlert className="h-4 w-4" />
                ) : (
                  <Ban className="h-4 w-4" />
                )}
                {decision === "allow" ? "Allowed" : decision === "warn" ? "Warning" : "Denied"}
              </div>

              <p className="mt-2 text-[13px] text-white/65">{result?.ok ? result.reason : ""}</p>

              <p className="mt-1 text-[11px] text-white/35">
                Plan valid till: {m.planEnd ? formatDateIST(m.planEnd) : "—"} · Dues:{" "}
                {m.duesPending > 0 ? formatINR(m.duesPending) : "₹0"}
              </p>

              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {decision !== "deny" && (
                  <Button onClick={allow} disabled={pending} size="lg" className="bg-[#00e676] text-[#031018] hover:bg-[#33ff9a]">
                    <CheckCircle2 className="h-4 w-4" /> Allow entry
                  </Button>
                )}
                <Button variant="secondary" size="lg" onClick={() => setResult(null)}>
                  Next member
                </Button>
                {m.duesPending > 0 && (
                  <Link
                    href="/owner/billing"
                    className="inline-flex h-11 items-center rounded-lg border border-white/10 px-4 text-[12px] font-semibold text-white/70 transition hover:text-white"
                  >
                    Collect payment
                  </Link>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

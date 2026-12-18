"use client";

import { useRef, useState, useTransition } from "react";
import { Camera, Info, Loader2, ScanLine, Trash2 } from "lucide-react";
import { deleteBodyScanAction } from "@/app/actions/wellness";
import { fileToCompressedDataUrl } from "@/lib/os/clientImage";

type ScanRow = {
  id: string;
  date: string;
  frontUrl: string | null;
  sideUrl: string | null;
  bfLow: number | null;
  bfHigh: number | null;
  confidence: string | null;
  summary: string | null;
};

type ScanResult = {
  bfLow: number;
  bfHigh: number;
  confidence: "low" | "medium";
  summary: string;
  observations: string[];
  focus: string[];
  posture: string;
  disclaimer: string;
};

export default function BodyScanPanel({ history }: { history: ScanRow[] }) {
  const frontRef = useRef<HTMLInputElement>(null);
  const sideRef = useRef<HTMLInputElement>(null);
  const [front, setFront] = useState<string | null>(null);
  const [side, setSide] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [savedInfo, setSavedInfo] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const pick = async (file: File | undefined, which: "front" | "side") => {
    setError(null);
    setResult(null);
    setSavedInfo(null);
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
      setError("Use a PNG, JPEG or WebP photo");
      return;
    }
    try {
      const data = await fileToCompressedDataUrl(file, { maxDim: 1280, quality: 0.8 });
      if (which === "front") setFront(data);
      else setSide(data);
    } catch {
      setError("Could not read that photo. Try another one.");
    }
  };

  const analyze = async () => {
    if (!front && !side) {
      setError("Add a front photo first");
      return;
    }
    setBusy(true);
    setError(null);
    setResult(null);
    setSavedInfo(null);
    try {
      const res = await fetch("/api/v1/ai/body-scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ front, side }),
      });
      const data = (await res.json().catch(() => null)) as
        | { result?: ScanResult; saved?: { id: string } | null; error?: string }
        | null;
      if (!res.ok || !data?.result) {
        setError(data?.error || "Body scan failed. Please try again.");
      } else {
        setResult(data.result);
        if (data.saved) setSavedInfo("Saved to your body scan history.");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const removeScan = (id: string) => {
    startTransition(async () => {
      const res = await deleteBodyScanAction(id);
      if (!res.ok) setError(res.error ?? "Could not remove scan");
    });
  };

  const previewBox = (src: string | null, label: string, onClear: () => void) =>
    src ? (
      <div className="relative overflow-hidden rounded-xl border border-os-line">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={label} className="h-44 w-full object-cover" />
        <button
          type="button"
          onClick={onClear}
          className="absolute right-2 top-2 rounded-lg bg-black/70 px-2 py-1 text-[10px] font-semibold text-white"
        >
          Remove
        </button>
      </div>
    ) : (
      <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-os-line bg-os-raised/40 text-[11px] text-os-muted">
        {label} photo not added
      </div>
    );

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <div className="flex items-center gap-2">
          <ScanLine className="h-4 w-4 text-os-accent" />
          <h2 className="text-[13px] font-semibold text-os-text">Body scan - body-fat range estimate</h2>
        </div>
        <p className="mt-1 text-[11.5px] leading-relaxed text-os-muted">
          Add a clear front photo (fitted clothes or shorts, good light, arms slightly away from the body). A side photo sharpens the
          estimate. AI returns a range, never a single exact number.
        </p>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div>
            {previewBox(front, "Front", () => setFront(null))}
            <input ref={frontRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => void pick(e.target.files?.[0], "front")} />
            <button
              type="button"
              onClick={() => frontRef.current?.click()}
              className="mt-2 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-os-line bg-os-raised text-[12px] font-semibold text-os-secondary hover:border-os-accent/40"
            >
              <Camera className="h-3.5 w-3.5" /> {front ? "Change front photo" : "Add front photo"}
            </button>
          </div>
          <div>
            {previewBox(side, "Side (optional)", () => setSide(null))}
            <input ref={sideRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => void pick(e.target.files?.[0], "side")} />
            <button
              type="button"
              onClick={() => sideRef.current?.click()}
              className="mt-2 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-os-line bg-os-raised text-[12px] font-semibold text-os-secondary hover:border-os-accent/40"
            >
              <Camera className="h-3.5 w-3.5" /> {side ? "Change side photo" : "Add side photo (optional)"}
            </button>
          </div>
        </div>

        <div className="mt-3 flex items-center gap-3">
          <button
            type="button"
            onClick={() => void analyze()}
            disabled={busy || (!front && !side)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-os-accent px-4 text-[12px] font-semibold text-[#031018] transition hover:bg-os-accent-strong disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ScanLine className="h-3.5 w-3.5" />}
            {busy ? "Analyzing photos..." : "Estimate body-fat range"}
          </button>
          {error && <span className="text-[11px] text-os-danger">{error}</span>}
        </div>
      </section>

      {result && (
        <section className="rounded-2xl border border-os-accent/30 bg-os-accent/5 p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-os-muted">Estimated body fat</p>
              <p className="text-[30px] font-semibold leading-none tabular-nums text-os-text">
                {result.bfLow}% <span className="text-[16px] font-normal text-os-muted">to</span> {result.bfHigh}%
              </p>
            </div>
            <span className="rounded-full border border-os-line bg-os-surface px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-os-muted">
              {result.confidence} confidence
            </span>
            {savedInfo && <span className="text-[10.5px] text-os-success">{savedInfo}</span>}
          </div>
          {result.summary && <p className="mt-2 text-[12px] leading-relaxed text-os-secondary">{result.summary}</p>}
          {result.observations.length > 0 && (
            <div className="mt-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-os-muted">What is visible</p>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-[11.5px] leading-relaxed text-os-secondary">
                {result.observations.map((o) => (
                  <li key={o}>{o}</li>
                ))}
              </ul>
            </div>
          )}
          {result.focus.length > 0 && (
            <div className="mt-3">
              <p className="text-[10px] font-bold uppercase tracking-wider text-os-muted">Training and nutrition focus</p>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-[11.5px] leading-relaxed text-os-secondary">
                {result.focus.map((o) => (
                  <li key={o}>{o}</li>
                ))}
              </ul>
            </div>
          )}
          {result.posture && <p className="mt-2 text-[11px] text-os-muted">Posture note: {result.posture}</p>}
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-os-warning/30 bg-os-warning/10 p-3">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-os-warning" />
            <p className="text-[11px] leading-relaxed text-os-secondary">{result.disclaimer}</p>
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <h2 className="text-[13px] font-semibold text-os-text">Body scan history</h2>
        {history.length === 0 ? (
          <p className="mt-2 text-[11.5px] text-os-muted">No body scans yet. Your saved estimates will appear here so you can track direction over time.</p>
        ) : (
          <ul className="mt-2 divide-y divide-os-line/70">
            {history.map((h) => (
              <li key={h.id} className="flex items-center gap-3 py-2.5">
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-os-line bg-os-raised">
                  {h.frontUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={h.frontUrl} alt={`Scan ${h.date}`} className="h-full w-full object-cover" crossOrigin="anonymous" />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-semibold text-os-text">
                    {h.bfLow ?? "?"}% - {h.bfHigh ?? "?"}%{" "}
                    <span className="font-normal text-os-muted">({h.confidence ?? "low"} confidence)</span>
                  </p>
                  <p className="truncate text-[11px] text-os-muted">
                    {h.date}
                    {h.summary ? ` - ${h.summary}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeScan(h.id)}
                  disabled={pending}
                  className="shrink-0 rounded-lg border border-os-line p-1.5 text-os-muted hover:border-os-danger/40 hover:text-os-danger disabled:opacity-50"
                  aria-label="Delete scan"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-[10.5px] text-os-muted">
          Estimates are not medical measurements. For precise numbers use a DEXA scan or calipers with a trained professional.
        </p>
      </section>
    </div>
  );
}

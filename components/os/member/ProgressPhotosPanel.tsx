"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export type ProgressPhotoView = { url: string; kind: string; date: string };

async function downscale(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("read failed"));
    reader.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("decode failed"));
    el.src = dataUrl;
  });
  const max = 900;
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.78);
}

export default function ProgressPhotosPanel({ photos }: { photos: ProgressPhotoView[] }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [kind, setKind] = useState<"front" | "back" | "side">("front");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  const normalized = useMemo(
    () =>
      photos.map((p) => ({
        ...p,
        kind: p.kind === "back" || p.kind === "side" ? p.kind : "front",
      })),
    [photos]
  );

  const byKind = useMemo(() => {
    const pick = (k: string) => normalized.filter((p) => p.kind === k);
    const front = pick("front");
    const back = pick("back");
    const side = pick("side");
    return { front, back, side };
  }, [normalized]);

  const [compareKind, setCompareKind] = useState<"front" | "back" | "side">("front");
  const list = byKind[compareKind];
  const before = list[0];
  const after = list.length > 1 ? list[list.length - 1] : undefined;
  const [split, setSplit] = useState(50);

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Choose an image file only");
      return;
    }
    setError(null);
    setOk(false);
    setBusy(true);
    try {
      const dataUrl = await downscale(file);
      const res = await fetch("/api/v1/member/progress/photo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, dataUrl }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "Photo could not be uploaded");
        return;
      }
      setOk(true);
      router.refresh();
    } catch {
      setError("Could not read that photo. Try another one.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as "front" | "back" | "side")}
          className="h-9 rounded-xl border border-os-line bg-os-inset px-2.5 text-[12px] text-os-text outline-none"
        >
          <option value="front">Front</option>
          <option value="back">Back</option>
          <option value="side">Side</option>
        </select>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
        <Button type="button" variant="secondary" onClick={() => fileRef.current?.click()} disabled={busy}>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
          {busy ? "Uploading…" : "Add progress photo"}
        </Button>
        {ok && <span className="text-[11px] text-os-success">Photo saved</span>}
        {error && <span className="text-[11px] text-os-danger">{error}</span>}
      </div>

      {normalized.length > 0 ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {(["front", "back", "side"] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setCompareKind(k)}
                className={`rounded-full border px-3 py-1 text-[10.5px] font-semibold capitalize ${
                  compareKind === k
                    ? "border-os-accent bg-os-accent-soft text-os-accent"
                    : "border-os-line bg-os-raised text-os-muted"
                }`}
              >
                {k} ({byKind[k].length})
              </button>
            ))}
          </div>

          {list.length === 0 || !before ? (
            <p className="rounded-xl border border-dashed border-os-line px-4 py-6 text-center text-[11.5px] text-os-muted">
              No {compareKind} photos yet. Upload one above with {compareKind} selected - the before/after
              comparison unlocks once that side has two photos.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="overflow-hidden rounded-xl border border-os-line bg-os-raised">
                <div className="flex items-center justify-between px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-os-muted">
                  <span>Before</span>
                  <span className="tabular-nums">{before?.date}</span>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={before.url} alt={`${compareKind} before`} className="h-56 w-full object-cover" />
              </div>
              {after ? (
                <div className="overflow-hidden rounded-xl border border-os-line bg-os-raised">
                  <div className="flex items-center justify-between px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-os-muted">
                    <span>Latest</span>
                    <span className="tabular-nums">{after.date}</span>
                  </div>
                  <div className="relative h-56 w-full overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={before.url} alt={`${compareKind} before`} className="absolute inset-0 h-full w-full object-cover" />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={after.url}
                      alt={`${compareKind} latest`}
                      className="absolute inset-0 h-full w-full object-cover"
                      style={{ clipPath: `inset(0 0 0 ${split}%)` }}
                    />
                    <div
                      className="pointer-events-none absolute inset-y-0 w-0.5 bg-white/80"
                      style={{ left: `${split}%` }}
                    />
                  </div>
                  <div className="px-3 py-2">
                    <input
                      type="range"
                      min={5}
                      max={95}
                      value={split}
                      onChange={(e) => setSplit(Number(e.target.value))}
                      aria-label="Drag to compare before and after"
                      className="w-full accent-[var(--os-accent,#38bdf8)]"
                    />
                    <p className="mt-1 text-[9.5px] text-os-muted">Drag to compare before (left) and latest (right).</p>
                  </div>
                </div>
              ) : (
                <div className="flex h-full min-h-[220px] items-center justify-center rounded-xl border border-dashed border-os-line px-4 text-center text-[11.5px] text-os-muted">
                  Upload another {compareKind} photo on a later date to unlock the before/after comparison.
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <p className="text-[11.5px] text-os-muted">
          No progress photos yet. Take a front photo today — it becomes your &ldquo;before&rdquo; picture.
        </p>
      )}
      <p className="text-[10.5px] text-os-muted">
        Photos are private to your account and stored on encrypted cloud media storage.
      </p>
    </div>
  );
}

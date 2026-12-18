"use client";

import { useRef, useState, useTransition } from "react";
import { Camera, Check, Loader2, Plus, RotateCcw, ScanLine, Trash2 } from "lucide-react";
import { confirmThaliAction } from "@/app/actions/wellness";
import { fileToCompressedDataUrl } from "@/lib/os/clientImage";

type Item = { name: string; qty: number; kcal: number; protein: number };

const round = (n: number, d = 0) => {
  const f = Math.pow(10, d);
  return Math.round(n * f) / f;
};

export default function ThaliScanner() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [items, setItems] = useState<Item[] | null>(null);
  // Snapshot of the AI estimate as returned by /thali, kept so the server can
  // diff it against the member's edits and learn the corrected portions.
  const [aiItems, setAiItems] = useState<Item[] | null>(null);
  const [learned, setLearned] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [logged, setLogged] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();

  const pick = async (file: File | undefined) => {
    setError(null);
    setNote(null);
    setItems(null);
    setAiItems(null);
    setLogged(null);
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
      setError("Use a PNG, JPEG or WebP photo");
      return;
    }
    try {
      setPhoto(await fileToCompressedDataUrl(file, { maxDim: 1024, quality: 0.8 }));
    } catch {
      setError("Could not read that photo. Try another one.");
    }
  };

  const scan = async () => {
    if (!photo) {
      setError("Add a photo of your thali first");
      return;
    }
    setBusy(true);
    setError(null);
    setNote(null);
    setItems(null);
    setAiItems(null);
    setLogged(null);
    try {
      const res = await fetch("/api/v1/ai/thali", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: photo, description: description.trim() || undefined }),
      });
      const data = (await res.json().catch(() => null)) as
        | { items?: Item[]; learned?: boolean; error?: string }
        | null;
      if (!res.ok || !data?.items?.length) {
        setError(data?.error || "Could not scan that photo. Try a top-down photo in good light.");
      } else {
        setItems(data.items);
        setAiItems(data.items.map((i) => ({ ...i })));
        setLearned(Boolean(data.learned));
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const update = (idx: number, key: keyof Item, value: string) => {
    setItems((prev) => {
      if (!prev) return prev;
      const next = prev.map((it, i) => {
        if (i !== idx) return it;
        if (key === "name") return { ...it, name: value };
        const n = Number(value);
        return { ...it, [key]: Number.isFinite(n) ? Math.max(0, n) : 0 };
      });
      return next;
    });
  };

  const remove = (idx: number) => setItems((prev) => (prev ? prev.filter((_, i) => i !== idx) : prev));
  const addRow = () => setItems((prev) => [...(prev ?? []), { name: "", qty: 1, kcal: 0, protein: 0 }]);

  const totals = (items ?? []).reduce(
    (a, it) => ({ kcal: a.kcal + it.kcal * it.qty, protein: a.protein + it.protein * it.qty }),
    { kcal: 0, protein: 0 }
  );

  const confirm = () => {
    if (!items || items.length === 0) return;
    if (items.some((i) => i.name.trim().length < 2 || i.kcal <= 0)) {
      setError("Every row needs a food name and calories above 0");
      return;
    }
    setError(null);
    startTransition(async () => {
      const predicted = (aiItems ?? items).map((i) => ({ ...i }));
      const res = await confirmThaliAction({
        description: description.trim() || undefined,
        predicted,
        corrected: items.map((i) => ({ ...i })),
        edited: false,
      });
      if (res.ok) {
        setLogged(res.count ?? items.length);
        setItems(null);
        setAiItems(null);
        setPhoto(null);
        setDescription("");
        setNote("Added to today's food log. Future scans will remember your corrected portions.");
      } else {
        setError(res.error ?? "Could not log the thali");
      }
    });
  };

  const inputCls =
    "h-8 w-full rounded-lg border border-os-line bg-os-inset px-2 text-[12px] text-os-text outline-none focus:border-os-accent/50";

  return (
    <div className="space-y-3">
      <p className="text-[11.5px] leading-relaxed text-os-muted">
        Snap your thali. AI lists each item with portion size and macros. Correct anything that looks off before confirming - the scanner
        learns your usual portions from every correction.
      </p>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" capture="environment" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-os-line bg-os-raised px-3 text-[12px] font-semibold text-os-secondary hover:border-os-accent/40"
        >
          <Camera className="h-3.5 w-3.5" /> {photo ? "Change photo" : "Add thali photo"}
        </button>
        <input
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={300}
          placeholder="Optional: 2 roti, dal, paneer sabzi"
          className="h-9 flex-1 rounded-xl border border-os-line bg-os-inset px-3 text-[12px] text-os-text outline-none focus:border-os-accent/50"
        />
        <button
          type="button"
          onClick={() => void scan()}
          disabled={busy || !photo}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-os-accent px-4 text-[12px] font-semibold text-[#031018] transition hover:bg-os-accent-strong disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ScanLine className="h-3.5 w-3.5" />}
          {busy ? "Scanning thali..." : "Scan thali"}
        </button>
      </div>

      {photo && (
        <div className="relative w-fit max-w-full overflow-hidden rounded-xl border border-os-line">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="Thali preview" className="max-h-48 object-contain" />
          <button
            type="button"
            onClick={() => {
              setPhoto(null);
              setItems(null);
              setAiItems(null);
            }}
            className="absolute right-2 top-2 rounded-lg bg-black/70 px-2 py-1 text-[10px] font-semibold text-white"
          >
            Remove
          </button>
        </div>
      )}

      {error && <p className="text-[11px] text-os-danger">{error}</p>}
      {note && <p className="text-[11px] text-os-success">{note}</p>}
      {learned && items && (
        <p className="text-[10.5px] text-os-accent">Personalised with your past corrections.</p>
      )}

      {items && (
        <div className="rounded-xl border border-os-line bg-os-raised/40 p-3">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-os-muted">Check and correct portions</p>
            <button type="button" onClick={addRow} className="inline-flex items-center gap-1 text-[11px] font-semibold text-os-accent hover:underline">
              <Plus className="h-3 w-3" /> Add item
            </button>
          </div>
          <div className="space-y-2">
            <div className="hidden grid-cols-[1fr_64px_78px_78px_28px] gap-2 text-[9.5px] font-bold uppercase tracking-wider text-os-muted sm:grid">
              <span>Food item</span>
              <span>Qty</span>
              <span>kcal / serving</span>
              <span>Protein g</span>
              <span />
            </div>
            {items.map((it, idx) => (
              <div key={idx} className="grid grid-cols-[1fr_64px_78px_78px_28px] items-center gap-2">
                <input value={it.name} onChange={(e) => update(idx, "name", e.target.value)} className={inputCls} placeholder="Food name" />
                <input inputMode="decimal" value={it.qty} onChange={(e) => update(idx, "qty", e.target.value)} className={inputCls} />
                <input inputMode="numeric" value={it.kcal} onChange={(e) => update(idx, "kcal", e.target.value)} className={inputCls} />
                <input inputMode="decimal" value={it.protein} onChange={(e) => update(idx, "protein", e.target.value)} className={inputCls} />
                <button type="button" onClick={() => remove(idx)} className="rounded-lg p-1 text-os-muted hover:text-os-danger" aria-label="Remove item">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-os-line pt-3">
            <p className="text-[12px] font-semibold text-os-text">
              Total: <span className="tabular-nums text-os-accent">{round(totals.kcal)} kcal</span>{" "}
              <span className="font-normal text-os-muted">and</span>{" "}
              <span className="tabular-nums text-os-accent">{round(totals.protein, 1)} g protein</span>
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void scan()}
                disabled={busy}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-os-line px-3 text-[11px] font-semibold text-os-secondary disabled:opacity-50"
              >
                <RotateCcw className="h-3 w-3" /> Rescan
              </button>
              <button
                type="button"
                onClick={confirm}
                disabled={pending}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-os-accent px-3 text-[11px] font-semibold text-[#031018] disabled:opacity-50"
              >
                {pending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                Confirm and log meal
              </button>
            </div>
          </div>
          <p className="mt-2 text-[10.5px] text-os-muted">
            kcal and protein are per one serving; total = per-serving value x quantity. Editing any value teaches the scanner your usual
            portions.
          </p>
        </div>
      )}

      {logged != null && !items && (
        <div className="flex items-center gap-2 rounded-xl border border-os-success/30 bg-os-success/10 px-3 py-2 text-[11.5px] text-os-success">
          <Check className="h-3.5 w-3.5" /> Logged {logged} item{logged === 1 ? "" : "s"} to today&apos;s food log.
        </div>
      )}
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addDocumentAction } from "@/app/actions/members";

const SELECT_CLASS =
  "flex h-10 w-full rounded-lg border border-input bg-secondary/60 px-3.5 py-2 text-sm text-foreground transition-colors focus:border-primary focus:bg-secondary focus-visible:outline-none";

export default function MemberDocForm({ memberId }: { memberId: string }) {
  const router = useRouter();
  const [type, setType] = useState("id");
  const [url, setUrl] = useState("");
  const [uploaded, setUploaded] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Images are downscaled in-browser and stored as data URLs (no external
  // storage needed); PDFs/other files still go via a Drive/S3 link paste.
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("image");
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      setUploaded(canvas.toDataURL("image/jpeg", 0.82));
    } catch {
      setError("Could not read that image. For PDFs, paste a Drive link instead.");
    }
  };

  const submit = () => {
    setError(null);
    startTransition(async () => {
      const res = await addDocumentAction({ memberId, type, url: uploaded ?? url });
      if (res.ok) {
        setUrl("");
        setUploaded(null);
        router.refresh();
      } else setError(res.error ?? "Document could not be added");
    });
  };

  return (
    <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] p-5">
      <h3 className="font-accent text-[11px] font-bold tracking-[0.18em] text-white/60 uppercase">
        Add document link
      </h3>
      <p className="mt-1 text-[11px] text-white/35">
        Upload an image (saved with the record), or paste a Drive/S3 link for PDFs.
      </p>
      {uploaded && <p className="mt-1 text-[11px] text-emerald-300">Image attached ✓ — click Add to save it.</p>}
      <div className="mt-4 grid gap-3 sm:grid-cols-[180px_1fr_auto]">
        <select value={type} onChange={(e) => setType(e.target.value)} className={SELECT_CLASS} aria-label="Document type">
          <option value="id">ID proof</option>
          <option value="medical">Medical certificate</option>
          <option value="agreement">Agreement</option>
          <option value="parq">PAR-Q</option>
        </select>
        <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://drive.google.com/…" />
        <label className="inline-flex h-9 cursor-pointer items-center rounded-xl border border-os-line px-3 text-[12px] font-semibold text-white/70 transition hover:bg-white/[0.04]">
          Upload image
          <input type="file" accept="image/*" onChange={onFile} className="hidden" />
        </label>
        <Button onClick={submit} disabled={pending || (!url.trim() && !uploaded)}>
          <Plus className="h-4 w-4" /> Add
        </Button>
      </div>
      {error && <p className="mt-2 text-[11px] text-[#ff8a8a]">{error}</p>}
      <div className="sr-only">
        <Label htmlFor="doc-url">Document URL</Label>
      </div>
    </div>
  );
}

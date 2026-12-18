"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Loader2, Upload, X } from "lucide-react";
import { updateMemberPhotoAction } from "@/app/actions/members";

export default function MemberAvatarUploader({
  memberId,
  name,
  initials,
  photoUrl,
}: {
  memberId: string;
  name: string;
  initials: string;
  photoUrl: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  async function handleFile(file: File) {
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/v1/media/upload", { method: "POST", body: fd });
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) {
        setError(json.error ?? "Upload failed");
        setBusy(false);
        return;
      }
      const upd = await updateMemberPhotoAction(memberId, json.url);
      if (!upd.ok) {
        setError(upd.error ?? "Could not save photo");
        setBusy(false);
        return;
      }
      setOpen(false);
      router.refresh();
    } catch {
      setError("Upload failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Click to change photo"
        className="group relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#0a8cff]/40 bg-[#0a8cff]/10 transition hover:ring-2 hover:ring-[#0a8cff]/50"
      >
        {photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photoUrl} alt={name} className="h-full w-full object-cover" />
        ) : (
          <span className="font-display text-lg text-[#7cc4ff]">{initials}</span>
        )}
        <span className="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 transition group-hover:opacity-100">
          <Camera className="h-4 w-4 text-white" />
        </span>
      </button>

      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/avif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFile(f);
        }}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="user"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFile(f);
        }}
      />

      {open && (
        <div className="absolute left-0 top-16 z-50 w-56 rounded-xl border border-os-border bg-os-surface p-2.5 shadow-xl">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-os-text">Update Photo</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-os-muted hover:text-os-text"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          {error && <p className="mb-2 text-[11px] text-red-400">{error}</p>}
          <div className="space-y-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => cameraRef.current?.click()}
              className="flex w-full items-center gap-2 rounded-lg border border-os-border bg-os-surface-inset px-3 py-2 text-xs font-medium text-os-text transition hover:bg-os-raised disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5 text-[#0a8cff]" />}
              <span>Click via Camera</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              className="flex w-full items-center gap-2 rounded-lg border border-os-border bg-os-surface-inset px-3 py-2 text-xs font-medium text-os-text transition hover:bg-os-raised disabled:opacity-50"
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5 text-emerald-400" />}
              <span>Upload Photo</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

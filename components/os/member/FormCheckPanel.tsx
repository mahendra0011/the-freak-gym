"use client";

import { useRef, useState } from "react";
import { Camera, Check, Loader2, ScanEye, TriangleAlert, Video, Wrench } from "lucide-react";
import { saveFormCheckAction } from "@/app/actions/coaching";

type Check = {
  exercise: string;
  visible: boolean;
  score: number | null;
  good: string[];
  fix: string[];
  unclear: string | null;
  safety: string | null;
};

async function downscaleImage(file: File): Promise<string> {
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
  const max = 1024;
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82);
}

export default function FormCheckPanel({ exercises }: { exercises: string[] }) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const videoFileRef = useRef<HTMLInputElement | null>(null);
  const [exercise, setExercise] = useState(exercises[0] ?? "Squat");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [check, setCheck] = useState<Check | null>(null);

  /** Save the AI result for trainer review (best-effort, never blocks the member). */
  const persistCheck = async (c: Check) => {
    try {
      await saveFormCheckAction({
        exercise: c.exercise || exercise,
        score: c.score,
        good: c.good,
        fix: c.fix,
        safety: c.safety,
      });
    } catch {
      // submission save is best-effort
    }
  };

  const run = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Choose an image file only");
      return;
    }
    setError(null);
    setCheck(null);
    setBusy(true);
    try {
      const dataUrl = await downscaleImage(file);
      const res = await fetch("/api/v1/ai/form-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: dataUrl, mimeType: "image/jpeg", exercise }),
      });
      const data = (await res.json()) as { check?: Check; error?: string };
      if (!res.ok) {
        setError(data.error ?? "Form-check failed");
        return;
      }
      setCheck(data.check ?? null);
      if (data.check) void persistCheck(data.check);
    } catch {
      setError("Could not connect to AI. Try again.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const runFrames = async (frames: string[]) => {
    setError(null);
    setCheck(null);
    setBusy(true);
    try {
      const res = await fetch("/api/v1/ai/form-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ images: frames, mimeType: "image/jpeg", exercise }),
      });
      const data = (await res.json()) as { check?: Check; error?: string };
      if (!res.ok) {
        setError(data.error ?? "Form-check failed");
        return;
      }
      setCheck(data.check ?? null);
      if (data.check) void persistCheck(data.check);
    } catch {
      setError("Could not connect to AI. Try again.");
    } finally {
      setBusy(false);
    }
  };

  /** Extract 4 frames across a short clip and send them in sequence. */
  const onVideo = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("video/")) {
      setError("Choose a video file only");
      return;
    }
    setError(null);
    setBusy(true);
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.src = url;
    try {
      await new Promise<void>((resolve, reject) => {
        video.onloadedmetadata = () => resolve();
        video.onerror = () => reject(new Error("load failed"));
      });
      const duration = video.duration || 0;
      if (!duration || !Number.isFinite(duration)) throw new Error("duration unknown");
      const fractions = [0.08, 0.38, 0.68, 0.95];
      const frames: string[] = [];
      const canvas = document.createElement("canvas");
      for (const frac of fractions) {
        video.currentTime = Math.max(0, duration * frac);
        await new Promise<void>((resolve) => {
          video.onseeked = () => resolve();
        });
        const scale = Math.min(1, 1024 / Math.max(1, video.videoWidth));
        canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
        canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          frames.push(canvas.toDataURL("image/jpeg", 0.82));
        }
      }
      if (frames.length === 0) throw new Error("no frames");
      setBusy(false);
      await runFrames(frames);
    } catch {
      setError("Could not extract frames from the video. Try a short clip (5-10 sec).");
      setBusy(false);
    } finally {
      URL.revokeObjectURL(url);
      if (videoFileRef.current) videoFileRef.current.value = "";
    }
  };

  const scoreColor =
    check?.score == null
      ? "text-os-muted"
      : check.score >= 8
        ? "text-os-success"
        : check.score >= 5
          ? "text-os-warning"
          : "text-os-danger";

  return (
    <div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => void run(e.target.files?.[0])}
      />
      <input
        ref={videoFileRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => void onVideo(e.target.files?.[0])}
      />
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={exercise}
          onChange={(e) => setExercise(e.target.value)}
          aria-label="Exercise"
          className="h-9 rounded-xl border border-os-line bg-os-inset px-3 text-[12.5px] text-os-text outline-none focus:border-os-accent/50"
        >
          {exercises.map((e) => (
            <option key={e} value={e}>{e}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-os-accent px-3.5 text-[12px] font-semibold text-[#031018] transition hover:bg-os-accent-strong disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
          {busy ? "Checking…" : "Check from photo"}
        </button>
        <button
          type="button"
          onClick={() => videoFileRef.current?.click()}
          disabled={busy}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-os-line bg-os-raised px-3.5 text-[12px] font-semibold text-os-text transition hover:border-os-accent/50 disabled:opacity-50"
        >
          <Video className="h-3.5 w-3.5 text-os-accent" />
          Check from video
        </button>
        <span className="inline-flex items-center gap-1 text-[10px] text-os-muted">
          <ScanEye className="h-3 w-3 text-os-accent" /> Side angle works best
        </span>
      </div>

      {error && <p className="mt-2 text-[11.5px] text-os-danger">{error}</p>}

      {check && (
        <div className="mt-3 space-y-3 rounded-xl border border-os-line bg-os-raised/50 p-3.5">
          <div className="flex items-center gap-3">
            <p className="text-[13px] font-semibold text-os-text">{check.exercise || exercise}</p>
            {check.score != null && (
              <span className={`text-[18px] font-bold tabular-nums ${scoreColor}`}>
                {check.score}<span className="text-[11px] text-os-muted">/10</span>
              </span>
            )}
            {!check.visible && (
              <span className="rounded-full bg-os-warning/15 px-2 py-0.5 text-[9.5px] font-semibold text-os-warning">
                Position not clear
              </span>
            )}
          </div>

          {check.good.length > 0 && (
            <div>
              <p className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-os-success">
                <Check className="h-3 w-3" /> Looking good
              </p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[12px] text-os-secondary">
                {check.good.map((g, i) => <li key={i}>{g}</li>)}
              </ul>
            </div>
          )}

          {check.fix.length > 0 && (
            <div>
              <p className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-os-accent">
                <Wrench className="h-3 w-3" /> Fix this
              </p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[12px] text-os-secondary">
                {check.fix.map((g, i) => <li key={i}>{g}</li>)}
              </ul>
            </div>
          )}

          {check.unclear && <p className="text-[11px] text-os-muted">Not clear: {check.unclear}</p>}
          {check.safety && (
            <p className="flex items-start gap-1.5 rounded-lg border border-os-warning/30 bg-os-warning/10 px-2.5 py-2 text-[11.5px] text-os-warning">
              <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {check.safety}
            </p>
          )}
        </div>
      )}

      <p className="mt-2 text-[10.5px] text-os-muted">
        This is an AI estimate, not medical advice. If it hurts, stop the set and ask your trainer.
      </p>
    </div>
  );
}

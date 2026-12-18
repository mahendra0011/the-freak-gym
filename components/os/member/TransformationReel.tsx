"use client";

import { useMemo, useRef, useState } from "react";
import { Download, Film, Image as ImageIcon, Loader2 } from "lucide-react";

type Photo = { url: string; kind: string; date: string };

function loadImg(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load photo for the reel"));
    img.src = url;
  });
}

function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const ir = img.width / img.height;
  const tr = w / h;
  let sw = img.width;
  let sh = img.height;
  let sx = 0;
  let sy = 0;
  if (ir > tr) {
    sw = img.height * tr;
    sx = (img.width - sw) / 2;
  } else {
    sh = img.width / tr;
    sy = (img.height - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function watermark(ctx: CanvasRenderingContext2D, w: number, h: number, gymName: string) {
  ctx.save();
  ctx.font = `700 ${Math.round(w * 0.034)}px system-ui, -apple-system, Segoe UI, sans-serif`;
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 8;
  const label = gymName.toUpperCase();
  const tw = ctx.measureText(label).width;
  ctx.fillText(label, w - tw - w * 0.04, h - h * 0.035);
  ctx.font = `600 ${Math.round(w * 0.022)}px system-ui, -apple-system, Segoe UI, sans-serif`;
  const tag = "THE FREAK GYM";
  const tagW = ctx.measureText(tag).width;
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.fillText(tag, w - tagW - w * 0.04, h - h * 0.035 - h * 0.042);
  ctx.restore();
}

function pickUrls(photos: Photo[]): { before: string | null; after: string | null; beforeDate: string | null; afterDate: string | null } {
  const sorted = [...photos].sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length === 0) return { before: null, after: null, beforeDate: null, afterDate: null };
  const before = sorted[0];
  const after = sorted[sorted.length - 1];
  return { before: before.url, after: after.url, beforeDate: before.date, afterDate: after.date };
}

export default function TransformationReel({ photos, gymName }: { photos: Photo[]; gymName: string }) {
  const { before, after, beforeDate, afterDate } = useMemo(() => pickUrls(photos), [photos]);
  const [pos, setPos] = useState(50);
  const [busy, setBusy] = useState<"card" | "reel" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const samePhoto = !before || !after || before === after;

  const download = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const makeCard = async () => {
    if (!before || !after) return;
    setBusy("card");
    setMessage(null);
    try {
      const W = 1080;
      const H = 1350;
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas not supported");
      const [imgB, imgA] = await Promise.all([loadImg(before), loadImg(after)]);
      const half = W * 0.5;
      drawCover(ctx, imgB, 0, 0, half, H);
      drawCover(ctx, imgA, half, 0, half, H);
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.fillRect(half - 2, 0, 4, H);
      // Bottom gradient + title
      const grad = ctx.createLinearGradient(0, H * 0.72, 0, H);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(1, "rgba(0,0,0,0.82)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, H * 0.72, W, H * 0.28);
      ctx.fillStyle = "#ffffff";
      ctx.font = "700 64px system-ui, -apple-system, Segoe UI, sans-serif";
      ctx.fillText("MY TRANSFORMATION", W * 0.05, H - 130);
      ctx.font = "500 30px system-ui, -apple-system, Segoe UI, sans-serif";
      ctx.fillStyle = "rgba(255,255,255,0.82)";
      ctx.fillText(`${beforeDate ?? ""}  to  ${afterDate ?? ""}`, W * 0.05, H - 84);
      watermark(ctx, W, H, gymName);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("Could not create the image");
      download(blob, `transformation-${afterDate ?? "today"}.png`);
      setMessage("Share card downloaded (1080 x 1350).");
    } catch (err) {
      const msg = (err as Error)?.message ?? "";
      setMessage(
        /tainted|insecure|SecurityError/i.test(msg) || /could not load/i.test(msg)
          ? "Photos could not be exported by the browser (CORS). You can still screenshot the before/after slider."
          : msg || "Could not create the share card."
      );
    } finally {
      setBusy(null);
    }
  };

  const makeReel = async () => {
    if (!before || !after) return;
    setBusy("reel");
    setMessage(null);
    setProgress(0);
    try {
      if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement.prototype.captureStream !== "function") {
        throw new Error("This browser cannot record video. Try Chrome, Edge or the latest Safari.");
      }
      const W = 720;
      const H = 1280;
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      canvasRef.current = canvas;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas not supported");
      const [imgB, imgA] = await Promise.all([loadImg(before), loadImg(after)]);
      const stream = canvas.captureStream(30);
      const mime = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"].find((m) =>
        MediaRecorder.isTypeSupported(m)
      );
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 3_500_000 } : undefined);
      const chunks: BlobPart[] = [];
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      const done = new Promise<void>((resolve) => {
        rec.onstop = () => resolve();
      });
      rec.start();

      const FPS = 30;
      const DURATION = 8;
      const total = FPS * DURATION;
      const startAt = performance.now();
      await new Promise<void>((resolve) => {
        const frame = () => {
          const t = Math.min(1, (performance.now() - startAt) / (DURATION * 1000));
          // 0-1.5s: before, 1.5-2.5s hold, 2.5-5s wipe, 5-8s after + title
          drawCover(ctx, imgB, 0, 0, W, H);
          let wipe = 0;
          if (t < 0.2) wipe = 0;
          else if (t < 0.32) wipe = 0;
          else if (t < 0.68) {
            const p = (t - 0.32) / 0.36;
            wipe = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
          } else wipe = 1;
          if (wipe > 0) {
            const edge = (W + 120) * wipe - 60;
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(edge + 60, 0);
            ctx.lineTo(W, 0);
            ctx.lineTo(W, H);
            ctx.lineTo(edge - 60, H);
            ctx.closePath();
            ctx.clip();
            drawCover(ctx, imgA, 0, 0, W, H);
            ctx.restore();
            if (wipe < 1) {
              ctx.save();
              ctx.strokeStyle = "rgba(255,255,255,0.9)";
              ctx.lineWidth = 6;
              ctx.beginPath();
              ctx.moveTo(edge + 60, 0);
              ctx.lineTo(edge - 60, H);
              ctx.stroke();
              ctx.restore();
            }
          }
          // Animated progress bar
          ctx.fillStyle = "rgba(255,255,255,0.25)";
          ctx.fillRect(0, H - 8, W, 8);
          ctx.fillStyle = "#22d3ee";
          ctx.fillRect(0, H - 8, W * t, 8);
          // Labels
          ctx.font = "700 34px system-ui, -apple-system, Segoe UI, sans-serif";
          ctx.fillStyle = "rgba(0,0,0,0.45)";
          const bLabel = "BEFORE";
          const bW = ctx.measureText(bLabel).width;
          ctx.fillRect(24, 40, bW + 32, 54);
          ctx.fillStyle = "#ffffff";
          ctx.fillText(bLabel, 40, 78);
          if (t > 0.68) {
            const aLabel = "AFTER";
            const aW = ctx.measureText(aLabel).width;
            ctx.fillStyle = "rgba(0,0,0,0.45)";
            ctx.fillRect(W - aW - 56, 40, aW + 32, 54);
            ctx.fillStyle = "#ffffff";
            ctx.fillText(aLabel, W - aW - 40, 78);
          }
          if (t > 0.8) {
            const alpha = Math.min(1, (t - 0.8) / 0.08);
            ctx.save();
            ctx.globalAlpha = alpha;
            const grad = ctx.createLinearGradient(0, H * 0.6, 0, H);
            grad.addColorStop(0, "rgba(0,0,0,0)");
            grad.addColorStop(1, "rgba(0,0,0,0.8)");
            ctx.fillStyle = grad;
            ctx.fillRect(0, H * 0.6, W, H * 0.4);
            ctx.fillStyle = "#ffffff";
            ctx.font = "700 52px system-ui, -apple-system, Segoe UI, sans-serif";
            ctx.fillText("MY TRANSFORMATION", 32, H - 150);
            ctx.font = "500 26px system-ui, -apple-system, Segoe UI, sans-serif";
            ctx.fillStyle = "rgba(255,255,255,0.85)";
            ctx.fillText(`${beforeDate ?? ""}  to  ${afterDate ?? ""}`, 32, H - 108);
            ctx.restore();
          }
          watermark(ctx, W, H, gymName);
          setProgress(Math.round(t * 100));
          if (t >= 1) resolve();
          else requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      });
      rec.stop();
      await done;
      const blob = new Blob(chunks, { type: mime ?? "video/webm" });
      const ext = (mime ?? "video/webm").includes("mp4") ? "mp4" : "webm";
      download(blob, `transformation-reel-${afterDate ?? "today"}.${ext}`);
      setMessage("Reel downloaded. Post it to your story - the gym watermark is included.");
    } catch (err) {
      const msg = (err as Error)?.message ?? "";
      setMessage(
        /tainted|insecure|SecurityError/i.test(msg) || /could not load/i.test(msg)
          ? "Browser blocked reading the photos (CORS), so the reel could not be recorded. The share card and slider still work."
          : msg || "Could not record the reel."
      );
    } finally {
      setBusy(null);
      setProgress(0);
    }
  };

  if (!before || !after) {
    return (
      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <h2 className="flex items-center gap-2 text-[13px] font-semibold text-os-text">
          <Film className="h-4 w-4 text-os-accent" /> Transformation timeline
        </h2>
        <p className="mt-2 text-[11.5px] text-os-muted">
          Add at least two progress photos (first and latest) and this becomes a before/after timeline with a shareable card and auto reel.
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-os-line bg-os-surface p-4">
      <div className="flex items-center gap-2">
        <Film className="h-4 w-4 text-os-accent" />
        <h2 className="text-[13px] font-semibold text-os-text">Transformation timeline</h2>
        <span className="ml-auto text-[10.5px] text-os-muted">
          {photos.length} photos - {beforeDate} to {afterDate}
        </span>
      </div>

      {/* Before / after compare slider */}
      <div className="relative mt-3 aspect-[4/5] w-full max-w-sm overflow-hidden rounded-xl border border-os-line bg-os-black select-none">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={after} alt="After" className="absolute inset-0 h-full w-full object-cover" crossOrigin="anonymous" draggable={false} />
        <div className="absolute inset-0 overflow-hidden" style={{ width: `${pos}%` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={before}
            alt="Before"
            className="absolute inset-0 h-full object-cover"
            style={{ width: `${10000 / Math.max(1, pos)}%`, maxWidth: "none" }}
            crossOrigin="anonymous"
            draggable={false}
          />
        </div>
        <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white/90" style={{ left: `${pos}%` }} />
        <span className="absolute left-2 top-2 rounded bg-black/60 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">Before</span>
        <span className="absolute right-2 top-2 rounded bg-black/60 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">After</span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={pos}
        onChange={(e) => setPos(Number(e.target.value))}
        className="mt-2 w-full max-w-sm accent-os-accent"
        aria-label="Drag to compare before and after"
      />

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void makeCard()}
          disabled={busy != null}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-os-line bg-os-raised px-3 text-[12px] font-semibold text-os-secondary hover:border-os-accent/40 disabled:opacity-50"
        >
          {busy === "card" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImageIcon className="h-3.5 w-3.5" />}
          Download share card
        </button>
        <button
          type="button"
          onClick={() => void makeReel()}
          disabled={busy != null}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-os-accent px-3 text-[12px] font-semibold text-[#031018] hover:bg-os-accent-strong disabled:opacity-50"
        >
          {busy === "reel" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Film className="h-3.5 w-3.5" />}
          {busy === "reel" ? `Recording reel ${progress}%` : "Auto-generate reel"}
        </button>
        <span className="text-[10.5px] text-os-muted">Watermarked: {gymName}</span>
      </div>
      {samePhoto && (
        <p className="mt-2 text-[11px] text-os-warning">Add a second photo on a later date to compare a real before and after.</p>
      )}
      {message && <p className="mt-2 text-[11px] leading-relaxed text-os-secondary">{message}</p>}
      <p className="mt-2 text-[10.5px] text-os-muted">
        The reel records an 8-second before-to-after wipe with the gym watermark ({gymName}). Download it and share from your phone.
        <Download className="ml-1 inline h-3 w-3" />
      </p>
    </section>
  );
}

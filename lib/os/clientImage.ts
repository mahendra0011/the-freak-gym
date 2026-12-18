/** Browser-only image helpers for AI uploads (resize + compress to a data URL). */

export async function fileToCompressedDataUrl(
  file: File,
  opts: { maxDim?: number; quality?: number; mime?: "image/jpeg" | "image/webp" } = {}
): Promise<string> {
  const maxDim = opts.maxDim ?? 1280;
  const quality = opts.quality ?? 0.82;
  const mime = opts.mime ?? "image/jpeg";

  const raw = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Could not read the file"));
    reader.readAsDataURL(file);
  });

  if (typeof document === "undefined" || file.type === "application/pdf") return raw;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Could not open the image"));
    el.src = raw;
  });

  const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
  const w = Math.max(1, Math.round((img.width || 1) * scale));
  const h = Math.max(1, Math.round((img.height || 1) * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return raw;
  ctx.drawImage(img, 0, 0, w, h);
  const out = canvas.toDataURL(mime, quality);
  return out.length < raw.length || raw.length > 2_500_000 ? out : raw;
}

/** True when a file looks like a PDF or an image we can send to the AI. */
export function isSupportedReportFile(file: File): boolean {
  return /^image\/(png|jpeg|webp)$/i.test(file.type) || file.type === "application/pdf";
}

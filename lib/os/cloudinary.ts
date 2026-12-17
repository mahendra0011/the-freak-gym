import { createHash } from "node:crypto";

/**
 * Upload a data URL (image or PDF) to Cloudinary when configured.
 * Returns the secure URL, or null when Cloudinary is not configured / upload failed
 * (caller decides whether to keep the data URL or reject).
 */
export async function uploadDataUrlIfConfigured(
  dataUrl: string,
  folder = "freak-gym/uploads"
): Promise<string | null> {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) return null;

  try {
    const timestamp = Math.floor(Date.now() / 1000);
    const sigBase = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = createHash("sha1").update(sigBase).digest("hex");
    const form = new FormData();
    form.set("file", dataUrl);
    form.set("api_key", apiKey);
    form.set("timestamp", String(timestamp));
    form.set("folder", folder);
    form.set("signature", signature);
    const resource = dataUrl.startsWith("data:application/pdf") ? "raw" : "image";
    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${resource}/upload`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const json = (await res.json().catch(() => ({}))) as { secure_url?: string };
    return json.secure_url ?? null;
  } catch {
    return null;
  }
}

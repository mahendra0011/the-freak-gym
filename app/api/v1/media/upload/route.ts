import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { z } from "zod";
import { apiError, requireApi } from "@/lib/auth/guard";
import { hasPermission, type Permission } from "@/lib/auth/permissions";
import { isDbConfigured } from "@/lib/db/client";
import { saveMediaAsset } from "@/lib/os/mongo";

const UPLOAD_PERMS: readonly Permission[] = [
  "members.create",
  "members.edit",
  "store.products",
  "store.purchase",
  "store.expenses",
  "store.settings",
  "inventory.manage",
  "staff.manage",
  "settings.manage",
  "crm.manage",
];

export const runtime = "nodejs";

/**
 * POST /api/v1/media/upload — upload an image to Cloudinary (signed) and
 * mirror its metadata into MongoDB's media_assets collection.
 * Body: { dataUrl: "data:image/...;base64,...", kind?: string, folder?: string }
 * Postgres stores only the returned URL on the owning row (member photo,
 * documents, website CMS) — Mongo is the media catalogue.
 */
const bodySchema = z.object({
  dataUrl: z
    .string()
    .min(100)
    .max(12_000_000)
    .refine(
      (v) => /^data:image\/(png|jpeg|webp|avif);base64,/i.test(v),
      "Send a base64 image data URL"
    ),
  kind: z.string().max(40).optional(),
  folder: z
    .string()
    .max(80)
    .regex(/^[a-zA-Z0-9/_-]*$/, "Invalid folder")
    .optional(),
});

function cloudinaryConfig() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (cloudName && apiKey && apiSecret) return { cloudName, apiKey, apiSecret };
  const url = process.env.CLOUDINARY_URL?.trim();
  if (url) {
    try {
      const u = new URL(url);
      return {
        cloudName: u.hostname,
        apiKey: u.username,
        apiSecret: u.password,
      };
    } catch {
      return null;
    }
  }
  return null;
}

export async function POST(req: Request) {
  const auth = await requireApi();
  if ("response" in auth) return auth.response;
  const { user, perms } = auth;
  const allowed =
    user.role === "owner" ||
    UPLOAD_PERMS.some((p) => hasPermission({ role: user.role, perms }, p));
  if (!allowed) {
    return apiError(403, "FORBIDDEN", "Permission required to upload media");
  }
  if (!user.gymId || !isDbConfigured()) {
    return NextResponse.json(
      { code: "DB_NOT_CONFIGURED", message: "Database is not configured yet" },
      { status: 503 }
    );
  }

  const cfg = cloudinaryConfig();
  if (!cfg) {
    return NextResponse.json(
      { code: "CLOUDINARY_NOT_CONFIGURED", message: "Image uploads are not configured. Set CLOUDINARY_* env vars." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ code: "INVALID_JSON", message: "Send a JSON body" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { code: "INVALID_BODY", message: "Send { dataUrl, kind?, folder? }" },
      { status: 400 }
    );
  }

  const folder = parsed.data.folder || "freak-gym";
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHash("sha1")
    .update(`folder=${folder}&timestamp=${timestamp}${cfg.apiSecret}`)
    .digest("hex");

  const form = new FormData();
  form.append("file", parsed.data.dataUrl);
  form.append("api_key", cfg.apiKey);
  form.append("timestamp", String(timestamp));
  form.append("folder", folder);
  form.append("signature", signature);

  let uploaded: { secure_url?: string; public_id?: string; bytes?: number; format?: string; width?: number; height?: number };
  try {
    const res = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloudName}/image/upload`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(30_000),
    });
    uploaded = (await res.json()) as typeof uploaded;
    if (!res.ok || !uploaded.secure_url) {
      return NextResponse.json(
        { code: "UPLOAD_FAILED", message: "Cloudinary upload failed" },
        { status: 502 }
      );
    }
  } catch {
    return NextResponse.json(
      { code: "UPLOAD_FAILED", message: "Could not reach Cloudinary" },
      { status: 502 }
    );
  }

  void saveMediaAsset({
    gymId: user.gymId,
    uploadedBy: user.id,
    kind: parsed.data.kind || "image",
    url: uploaded.secure_url,
    publicId: uploaded.public_id ?? null,
    bytes: uploaded.bytes ?? null,
    format: uploaded.format ?? null,
    width: uploaded.width ?? null,
    height: uploaded.height ?? null,
  });

  return NextResponse.json({ url: uploaded.secure_url, publicId: uploaded.public_id ?? null });
}

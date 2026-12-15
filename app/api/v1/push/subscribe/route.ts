import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import {
  deletePushSubscription,
  isSafePushEndpoint,
  pushConfigured,
  savePushSubscription,
} from "@/lib/os/push";

export const runtime = "nodejs";

const subSchema = z.object({
  endpoint: z
    .string()
    .url()
    .max(1000)
    .refine((v) => isSafePushEndpoint(v), "Invalid push endpoint"),
  keys: z.object({ p256dh: z.string().min(10).max(500), auth: z.string().min(5).max(500) }),
});

/** POST { subscription } — register this device for Web Push. */
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in" }, { status: 401 });
  if (!pushConfigured()) return NextResponse.json({ error: "Push is not configured" }, { status: 503 });
  if (!isDbConfigured()) return NextResponse.json({ error: "Database is not configured yet" }, { status: 503 });

  let body: { subscription?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = subSchema.safeParse(body.subscription ?? body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid subscription" }, { status: 400 });

  await savePushSubscription(user.id, parsed.data, req.headers.get("user-agent") ?? undefined);
  return NextResponse.json({ ok: true });
}

/** DELETE { endpoint } — unregister this device. */
export async function DELETE(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in" }, { status: 401 });
  let body: { endpoint?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
  if (!endpoint) return NextResponse.json({ error: "endpoint required" }, { status: 400 });
  await deletePushSubscription(user.id, endpoint);
  return NextResponse.json({ ok: true });
}

/** GET — whether push is configured + the public key for subscribe(). */
export async function GET() {
  return NextResponse.json({
    configured: pushConfigured(),
    publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null,
  });
}

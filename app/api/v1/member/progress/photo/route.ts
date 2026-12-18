import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { uploadDataUrlIfConfigured } from "@/lib/os/cloudinary";
import { saveProgressPhoto } from "@/lib/os/coaching";

export const runtime = "nodejs";

const MAX_DATA_URL_CHARS = 8_000_000; // ~6 MB binary

/** POST /api/v1/member/progress/photo — upload a before/after progress photo. */
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in" }, { status: 401 });
  if (!user.gymId || !isDbConfigured()) {
    return NextResponse.json({ error: "Database is not configured yet" }, { status: 503 });
  }
  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) return NextResponse.json({ error: "Join the gym first" }, { status: 403 });

  let body: { kind?: string; dataUrl?: string };
  try {
    body = (await req.json()) as { kind?: string; dataUrl?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  const kind = body.kind === "back" || body.kind === "side" ? body.kind : "front";
  const dataUrl = typeof body.dataUrl === "string" ? body.dataUrl : "";
  if (
    !dataUrl ||
    dataUrl.length > MAX_DATA_URL_CHARS ||
    !/^data:image\/(png|jpeg|webp);base64,/i.test(dataUrl)
  ) {
    return NextResponse.json({ error: "Send a PNG, JPEG or WebP image under 6 MB" }, { status: 400 });
  }

  const url = await uploadDataUrlIfConfigured(dataUrl, `freak-gym/progress/${memberId}`);
  if (!url) {
    return NextResponse.json(
      { error: "Photo storage is not configured. Ask the gym to set CLOUDINARY_* env vars." },
      { status: 503 }
    );
  }

  await saveProgressPhoto(user.gymId, memberId, kind, url);
  revalidatePath("/member/progress");
  return NextResponse.json({ ok: true, url });
}

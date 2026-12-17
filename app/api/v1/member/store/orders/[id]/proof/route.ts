import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { uploadDataUrlIfConfigured } from "@/lib/os/cloudinary";
import { getMemberIdByUserId } from "@/lib/os/members";
import { StoreError } from "@/lib/os/store/core";
import { submitOrderProof } from "@/lib/os/store/member-orders";

const proofSchema = z.object({
  utr: z.string().trim().min(4).max(40),
  amount: z.number().positive(),
  paidAt: z.string().max(40).nullish(),
  proofDataUrl: z.string().min(20).max(6_000_000),
  note: z.string().max(500).nullish(),
});

/** POST /api/v1/member/store/orders/[id]/proof - payment screenshot/PDF + UTR. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ message: "Login required" }, { status: 401 });
  if (!user.gymId || !isDbConfigured()) return NextResponse.json({ message: "Database not configured" }, { status: 503 });
  const { id } = await params;
  try {
    const parsed = proofSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ message: parsed.error.issues[0]?.message ?? "Invalid payment details" }, { status: 400 });
    }
    const d = parsed.data;
    if (!/^data:(image\/(png|jpeg|webp|avif)|application\/pdf);base64,/i.test(d.proofDataUrl)) {
      return NextResponse.json({ message: "Proof image (PNG/JPEG/WebP) ya PDF hona is required" }, { status: 400 });
    }
    const memberId = await getMemberIdByUserId(user.gymId, user.id);
    if (!memberId) return NextResponse.json({ message: "Member profile not found" }, { status: 404 });

    const proofUrl = (await uploadDataUrlIfConfigured(d.proofDataUrl, "freak-gym/order-proofs")) ?? d.proofDataUrl;
    await submitOrderProof(user.gymId, memberId, id, {
      utr: d.utr,
      amount: d.amount,
      paidAt: d.paidAt ?? null,
      proofUrl,
      proofType: d.proofDataUrl.startsWith("data:application/pdf") ? "pdf" : "image",
      note: d.note ?? null,
    });
    try {
      const { notifyGymTeam } = await import("@/lib/os/notifications");
      await notifyGymTeam(user.gymId, {
        title: "Store order payment submitted",
        body: `UTR ${d.utr} · ₹${d.amount} - verify and order confirm do`,
        url: "/owner/store/orders",
      });
    } catch {
      /* notification best-effort */
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof StoreError) return NextResponse.json({ message: e.message, code: e.code }, { status: e.status });
    console.error("[member/store/orders proof]", e);
    return NextResponse.json({ message: "Payment proof could not be submitted" }, { status: 500 });
  }
}

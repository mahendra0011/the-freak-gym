import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { StoreError } from "@/lib/os/store/core";
import { addProductReview, listProductReviews } from "@/lib/os/store/member-extras";

/** GET /api/v1/member/store/reviews?productId= · POST { productId, orderId?, rating, comment? } */
export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ message: "Login required" }, { status: 401 });
  if (!user.gymId || !isDbConfigured()) return NextResponse.json({ avg: null, count: 0, items: [] });
  const productId = new URL(req.url).searchParams.get("productId") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(productId)) return NextResponse.json({ avg: null, count: 0, items: [] });
  return NextResponse.json(await listProductReviews(user.gymId, productId));
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ message: "Login required" }, { status: 401 });
  if (!user.gymId || !isDbConfigured()) return NextResponse.json({ message: "Database not configured" }, { status: 503 });
  const parsed = z
    .object({
      productId: z.string().uuid(),
      orderId: z.string().uuid().nullish(),
      rating: z.number().min(1).max(5),
      comment: z.string().max(500).nullish(),
    })
    .safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Rating 1-5 do" }, { status: 400 });
  try {
    const memberId = await getMemberIdByUserId(user.gymId, user.id);
    if (!memberId) return NextResponse.json({ message: "Member profile not found" }, { status: 404 });
    await addProductReview(user.gymId, memberId, parsed.data);
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof StoreError) return NextResponse.json({ message: e.message }, { status: e.status });
    return NextResponse.json({ message: "Review could not be saved" }, { status: 500 });
  }
}

import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured, withTenant } from "@/lib/db/client";
import { members } from "@/lib/db/schema";
import { StoreError } from "@/lib/os/store/core";
import { createMemberOrder, listMemberOrders } from "@/lib/os/store/orders";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ message: "Login required" }, { status: 401 });
  if (!user.gymId || !isDbConfigured()) {
    return NextResponse.json({ items: [] });
  }
  const memberId = await withTenant(user.gymId, async (tx) => {
    const [m] = await tx
      .select({ id: members.id })
      .from(members)
      .where(and(eq(members.gymId, user.gymId!), eq(members.userId, user.id)))
      .limit(1);
    return m?.id ?? null;
  });
  if (!memberId) return NextResponse.json({ items: [] });
  const items = await listMemberOrders(user.gymId, { memberId });
  return NextResponse.json({ items });
}

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ message: "Login required" }, { status: 401 });
  if (!user.gymId || !isDbConfigured()) {
    return NextResponse.json({ message: "Database not configured" }, { status: 503 });
  }
  try {
    const body = (await req.json()) as {
      productId?: string;
      qty?: number;
      utr?: string;
      proofUrl?: string;
      notes?: string | null;
    };
    if (!body.productId) {
      return NextResponse.json({ message: "Product required" }, { status: 400 });
    }
    const order = await createMemberOrder(user.gymId, user.id, {
      productId: body.productId,
      qty: Number(body.qty ?? 1),
      utr: String(body.utr ?? ""),
      proofUrl: String(body.proofUrl ?? ""),
      notes: body.notes ?? null,
    });
    return NextResponse.json({ ok: true, order }, { status: 201 });
  } catch (e) {
    if (e instanceof StoreError) {
      return NextResponse.json({ message: e.message, code: e.code }, { status: e.status });
    }
    return NextResponse.json({ message: "Order place nahi hua" }, { status: 500 });
  }
}

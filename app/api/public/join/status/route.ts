import { NextResponse } from "next/server";
import { and, asc, eq, isNull, or, sql } from "drizzle-orm";
import { clientKey, rateLimited } from "@/lib/auth/rate-limit";
import { getDb } from "@/lib/db/client";
import { gyms, members, users } from "@/lib/db/schema";

export async function GET(req: Request) {
  if (rateLimited(`public-status:${clientKey(req)}`, 30, 10 * 60_000)) {
    return NextResponse.json({ ok: false, error: "Too many requests. Please try again in 10 minutes." }, { status: 429 });
  }
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim();
  if (!q || q.length < 4) {
    return NextResponse.json({ ok: false, error: "Enter your 10-digit phone or Application ID" }, { status: 400 });
  }

  const db = getDb();
  if (!db) {
    return NextResponse.json({ ok: false, error: "Database unavailable" }, { status: 503 });
  }

  const [gym] = await db.select({ id: gyms.id }).from(gyms).orderBy(asc(gyms.createdAt)).limit(1);
  if (!gym) return NextResponse.json({ ok: false, error: "No gym found" }, { status: 404 });

  const [row] = await db
    .select({
      memberId: members.id,
      memberCode: members.memberCode,
      status: members.status,
      source: members.source,
      name: users.name,
      email: users.email,
      phone: users.phone,
      customFieldsJson: members.customFieldsJson,
    })
    .from(members)
    .innerJoin(users, eq(users.id, members.userId))
    .where(
      and(
        eq(members.gymId, gym.id),
        isNull(members.deletedAt),
        or(
          eq(users.phone, q.replace(/\D/g, "").slice(-10)),
          sql`lower(${members.memberCode}) = lower(${q})`,
          sql`lower(${members.customFieldsJson}->>'appNo') = lower(${q})`
        )
      )
    )
    .limit(1);

  if (!row) {
    return NextResponse.json({ ok: false, error: "No application found for this Phone / Application ID" }, { status: 404 });
  }

  const cf = (row.customFieldsJson as Record<string, string> | null) ?? {};
  const appStatus =
    row.status === "active"
      ? "approved"
      : row.status === "blocked"
        ? "rejected"
        : cf.applicationStatus || "pending_approval";

  return NextResponse.json({
    ok: true,
    application: {
      appNo: cf.appNo || row.memberCode,
      name: row.name,
      planName: cf.joinPlanName || "Membership Plan",
      totalAmount: cf.totalAmount || null,
      paidAmount: cf.paidAmount || null,
      utr: cf.utr || null,
      status: appStatus,
      reason: cf.rejectionReason || cf.correctionNote || null,
    },
  });
}

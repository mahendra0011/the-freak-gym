import { NextResponse } from "next/server";
import { updateMemberStatuses } from "@/lib/os/status-engine";
import { getDb } from "@/lib/db/client";
import { checkCronSecret } from "@/lib/auth/cron-secret";

function cronGate(req: Request) {
  const verdict = checkCronSecret(req.headers.get("x-cron-secret"));
  if (verdict === "unconfigured") {
    return NextResponse.json(
      { error: "CRON_SECRET is not set on the server" },
      { status: 503 }
    );
  }
  if (verdict !== "ok") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}

/**
 * POST /api/v1/status/update
 * Cron endpoint: updates member statuses for all gyms.
 * Call with cron secret header for security.
 */
export async function POST(req: Request) {
  const gate = cronGate(req);
  if (gate) return gate;

  const db = getDb();
  if (!db) {
    return NextResponse.json({ error: "DB not configured" }, { status: 503 });
  }

  // Fetch all gyms
  const { gyms } = await import("@/lib/db/schema");
  const allGyms = await db.select({ id: gyms.id }).from(gyms);

  let totalChanges = 0;
  const results: { gymId: string; changes: number; error?: string }[] = [];

  for (const g of allGyms) {
    try {
      const changes = await updateMemberStatuses(g.id);
      totalChanges += changes.length;
      results.push({ gymId: g.id, changes: changes.length });
    } catch (err) {
      results.push({
        gymId: g.id,
        changes: -1,
        error: err instanceof Error ? err.message : "Status update failed",
      });
    }
  }

  return NextResponse.json({
    ok: true,
    totalChanges,
    gyms: results,
  });
}

/**
 * GET /api/v1/status/update - dry run (no changes, just report)
 */
export async function GET(req: Request) {
  const gate = cronGate(req);
  if (gate) return gate;
  return NextResponse.json({ ok: true, message: "Use POST to run status update" });
}
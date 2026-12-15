import { NextResponse } from "next/server";
import { asc } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { gyms } from "@/lib/db/schema";
import { runReminders } from "@/lib/os/reminders";
import { checkCronSecret } from "@/lib/auth/cron-secret";

/**
 * Reminder cron (C3): POST/GET se saare gyms par triggers queue karo.
 * Schedule externally (Vercel Cron / cron-job.org):
 *   expiry+dues 09:00 IST · birthdays 08:00 IST · absent digest 18:00 IST
 * Protect with CRON_SECRET header: x-cron-secret.
 */
async function handle(req: Request) {
  const verdict = checkCronSecret(req.headers.get("x-cron-secret"));
  if (verdict === "unconfigured") {
    // Fail closed: without a secret this endpoint must never run unauthenticated.
    return NextResponse.json(
      { code: "CRON_NOT_CONFIGURED", message: "CRON_SECRET is not set on the server. Give it to your developer to configure." },
      { status: 503 }
    );
  }
  if (verdict !== "ok") {
    return NextResponse.json({ code: "UNAUTHORIZED", message: "Invalid cron secret" }, { status: 401 });
  }

  const db = getDb();
  if (!db) {
    return NextResponse.json({ code: "DB_NOT_CONFIGURED", message: "Database is not configured yet" }, { status: 503 });
  }

  const gymRows = await db.select({ id: gyms.id }).from(gyms).orderBy(asc(gyms.createdAt));
  const results: Record<string, unknown>[] = [];

  for (const gym of gymRows) {
    try {
      const counts = await runReminders(gym.id);
      results.push({ gymId: gym.id, ...counts });
    } catch (e) {
      results.push({ gymId: gym.id, error: e instanceof Error ? e.message : "failed" });
    }
  }

  return NextResponse.json({ ok: true, at: new Date().toISOString(), gyms: results });
}

export async function POST(req: Request) {
  return handle(req);
}

export async function GET(req: Request) {
  return handle(req);
}

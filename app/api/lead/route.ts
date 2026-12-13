import { NextResponse } from "next/server";
import { leadSchema } from "@/lib/schema";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = leadSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, errors: parsed.error.flatten().fieldErrors },
        { status: 400 }
      );
    }

    // Honeypot check
    if (parsed.data.website) {
      return NextResponse.json({ ok: true });
    }

    // CRM auto-capture (E5): website lead goes straight into the pipeline.
    try {
      const { getDb } = await import("@/lib/db/client");
      const db = getDb();
      if (db) {
        const { leads, gyms } = await import("@/lib/db/schema");
        const { asc } = await import("drizzle-orm");
        const [gym] = await db.select({ id: gyms.id }).from(gyms).orderBy(asc(gyms.createdAt)).limit(1);
        if (gym) {
          await db.insert(leads).values({
            gymId: gym.id,
            name: parsed.data.name,
            phone: parsed.data.phone,
            source: "website",
            interest: parsed.data.goal || null,
            temperature: "warm",
            stage: "new",
            notes: parsed.data.message || null,
          });
        }
      }
    } catch (e) {
      console.error("[FREAK GYM LEAD] CRM insert failed", e);
    }

    // Forward to Google Sheets Apps Script webhook if configured
    if (process.env.SHEET_WEBHOOK_URL) {
      await fetch(process.env.SHEET_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...parsed.data,
          createdAt: new Date().toISOString(),
        }),
      });
    } else {
      console.log("[FREAK GYM LEAD]", {
        name: parsed.data.name,
        phone: parsed.data.phone,
        goal: parsed.data.goal,
        message: parsed.data.message,
      });
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

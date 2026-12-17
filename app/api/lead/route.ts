import { NextResponse } from "next/server";
import { clientKey, rateLimited } from "@/lib/auth/rate-limit";
import { leadSchema } from "@/lib/schema";

export async function POST(req: Request) {
  try {
    if (rateLimited(`public-lead:${clientKey(req)}`, 15, 10 * 60_000)) {
      return NextResponse.json({ ok: false, error: "Bahut zyada requests. 10 minute baad try karein." }, { status: 429 });
    }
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
    // Honest result: success is only reported when the lead was actually
    // persisted somewhere (CRM DB or the Sheets webhook).
    let saved = false;
    try {
      const { getDb, withTenant } = await import("@/lib/db/client");
      const db = getDb();
      if (db) {
        const { leads, gyms } = await import("@/lib/db/schema");
        const { and, asc, eq } = await import("drizzle-orm");
        const [gym] = await db.select({ id: gyms.id }).from(gyms).orderBy(asc(gyms.createdAt)).limit(1);
        if (gym) {
          saved = await withTenant(gym.id, async (tx) => {
            const [existingLead] = await tx
              .select({ id: leads.id, notes: leads.notes, source: leads.source, stage: leads.stage })
              .from(leads)
              .where(and(eq(leads.gymId, gym.id), eq(leads.phone, parsed.data.phone)))
              .limit(1);

            const extraNotes = [
              parsed.data.email ? `Email: ${parsed.data.email}` : "",
              parsed.data.timing ? `Timing: ${parsed.data.timing}` : "",
              parsed.data.heardFrom ? `Heard from: ${parsed.data.heardFrom}` : "",
              parsed.data.message || "",
            ]
              .filter(Boolean)
              .join(" | ");

            if (existingLead) {
              const stamped = `[Re-enquired] ${parsed.data.goal}${extraNotes ? ` — ${extraNotes}` : ""}`;
              // A closed lead must re-enter the pipeline, warna enquiry "gayab" lagti hai.
              const reopen = existingLead.stage === "joined" || existingLead.stage === "lost";
              await tx
                .update(leads)
                .set({
                  interest: parsed.data.goal || null,
                  source: parsed.data.qrSource || existingLead.source || "website",
                  temperature: "warm",
                  stage: reopen ? "new" : existingLead.stage,
                  notes: existingLead.notes ? `${existingLead.notes}\n${stamped}` : stamped,
                })
                .where(eq(leads.id, existingLead.id));
            } else {
              await tx.insert(leads).values({
                gymId: gym.id,
                name: parsed.data.name,
                phone: parsed.data.phone,
                source: parsed.data.qrSource || "website",
                interest: parsed.data.goal || null,
                temperature: "warm",
                stage: "new",
                notes: extraNotes || null,
              });
            }
            return true;
          });
          if (saved) {
            try {
              const { notifyGymTeam } = await import("@/lib/os/notifications");
              await notifyGymTeam(gym.id, { title: "New enquiry", body: `${parsed.data.name} · ${parsed.data.phone} · ${parsed.data.goal}` });
            } catch {
              /* notification best-effort */
            }
          }
        }
      }
    } catch (e) {
      console.error("[FREAK GYM LEAD] CRM insert failed", e);
    }

    // Forward to Google Sheets Apps Script webhook if configured
    if (process.env.SHEET_WEBHOOK_URL) {
      try {
        const res = await fetch(process.env.SHEET_WEBHOOK_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...parsed.data,
            createdAt: new Date().toISOString(),
          }),
        });
        if (res.ok) saved = true;
      } catch (e) {
        console.error("[FREAK GYM LEAD] Sheets forward failed", e);
      }
    }

    console.log("[FREAK GYM LEAD]", {
      name: parsed.data.name,
      phone: parsed.data.phone,
      goal: parsed.data.goal,
      message: parsed.data.message,
      saved,
    });

    if (!saved) {
      return NextResponse.json(
        { ok: false, error: "Could not save your enquiry right now. Please call or WhatsApp us." },
        { status: 503 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

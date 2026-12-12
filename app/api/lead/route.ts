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

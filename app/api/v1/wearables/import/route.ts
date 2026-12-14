import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { getMemberIdByUserId } from "@/lib/os/members";
import { importHealthSamples } from "@/lib/os/wearables";

export const runtime = "nodejs";

/**
 * Wearable sync endpoint. A phone companion (Health Connect / Apple Health
 * shortcut / Garmin-Fitbit bridge) POSTs daily samples here:
 *   { samples: [{ date, steps, activeKcal, restingHr, sleepHours, distanceKm, source }] }
 * Auth = normal member session cookie.
 */
const bodySchema = z.object({
  samples: z
    .array(
      z.object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        source: z.string().optional(),
        steps: z.coerce.number().nullable().optional(),
        activeKcal: z.coerce.number().nullable().optional(),
        restingHr: z.coerce.number().nullable().optional(),
        sleepHours: z.coerce.number().nullable().optional(),
        distanceKm: z.coerce.number().nullable().optional(),
      })
    )
    .min(1)
    .max(366),
});

export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Please sign in" }, { status: 401 });
  if (!user.gymId || !isDbConfigured()) {
    return NextResponse.json({ error: "Database is not configured yet" }, { status: 503 });
  }

  const memberId = await getMemberIdByUserId(user.gymId, user.id);
  if (!memberId) return NextResponse.json({ error: "Member record not found" }, { status: 404 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid samples payload" }, { status: 400 });
  }

  const imported = await importHealthSamples(user.gymId, memberId, parsed.data.samples);
  return NextResponse.json({ ok: true, imported });
}

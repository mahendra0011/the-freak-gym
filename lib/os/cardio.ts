import { and, desc, eq } from "drizzle-orm";
import { withTenant } from "@/lib/db/client";
import { cardioSessions, memberGoals, members } from "@/lib/db/schema";
import { todayIST } from "./membership";
import {
  cardioCalories,
  isValidGeoPoint,
  routeDistanceKm,
  type CardioActivity,
  type GeoPoint,
} from "./cardioMath";

export type CardioInput = {
  activity: CardioActivity;
  distanceKm?: number;
  durationSec: number;
  date?: string;
  route?: GeoPoint[];
  calories?: number;
};

export type CardioRow = {
  id: string;
  activity: CardioActivity;
  distanceKm: number;
  durationSec: number;
  calories: number | null;
  date: string;
  hasRoute: boolean;
  createdAt: string;
};

/** Save a cardio session (manual distance or GPS route) and estimate calories. */
export async function logCardioSession(
  gymId: string,
  memberId: string,
  input: CardioInput
): Promise<{ id: string; distanceKm: number; durationSec: number; calories: number }> {
  return withTenant(gymId, async (tx) => {
    const [m] = await tx
      .select({ gymId: members.gymId })
      .from(members)
      .where(eq(members.id, memberId))
      .limit(1);
    if (!m || m.gymId !== gymId) throw new Error("Member not found");

    const route =
      Array.isArray(input.route) && input.route.length >= 2
        ? input.route
            .filter(isValidGeoPoint)
            .map((p): GeoPoint => (typeof p.t === "number" && Number.isFinite(p.t) ? { lat: p.lat, lng: p.lng, t: Math.round(p.t) } : { lat: p.lat, lng: p.lng }))
        : null;
    const rawDistance =
      route && route.length >= 2 ? routeDistanceKm(route) : Number(input.distanceKm ?? 0);
    const distanceKm = Math.round(rawDistance * 100) / 100;
    if (!(distanceKm > 0)) throw new Error("Distance must be above 0");
    if (distanceKm > 500) throw new Error("Distance looks too large");
    const durationSec = Math.round(Number(input.durationSec));
    if (!Number.isFinite(durationSec) || durationSec < 10) throw new Error("Duration must be at least 10 seconds");
    if (durationSec > 24 * 3600) throw new Error("Duration cannot exceed 24 hours");

    const [g] = await tx
      .select({ weightKg: memberGoals.weightKg })
      .from(memberGoals)
      .where(eq(memberGoals.memberId, memberId))
      .limit(1);
    const weight = Number(g?.weightKg ?? 70) || 70;
    const calories =
      input.calories && input.calories > 0
        ? Math.round(input.calories)
        : cardioCalories(input.activity, weight, distanceKm);

    const [row] = await tx
      .insert(cardioSessions)
      .values({
        memberId,
        activity: input.activity,
        distanceKm: distanceKm.toFixed(2),
        durationSec,
        calories,
        routeJson: route,
        date: input.date || todayIST(),
      })
      .returning({ id: cardioSessions.id });

    return { id: row.id, distanceKm, durationSec, calories };
  });
}

export async function listCardioSessions(
  gymId: string,
  memberId: string,
  limit = 20
): Promise<CardioRow[]> {
  return withTenant(gymId, async (tx) => {
    const rows = await tx
      .select({
        id: cardioSessions.id,
        activity: cardioSessions.activity,
        distanceKm: cardioSessions.distanceKm,
        durationSec: cardioSessions.durationSec,
        calories: cardioSessions.calories,
        routeJson: cardioSessions.routeJson,
        date: cardioSessions.date,
        createdAt: cardioSessions.createdAt,
      })
      .from(cardioSessions)
      .where(eq(cardioSessions.memberId, memberId))
      .orderBy(desc(cardioSessions.date), desc(cardioSessions.createdAt))
      .limit(Math.min(Math.max(limit, 1), 100));
    return rows.map((r) => ({
      id: r.id,
      activity: (r.activity as CardioActivity) || "run",
      distanceKm: Number(r.distanceKm),
      durationSec: r.durationSec,
      calories: r.calories,
      date: r.date,
      hasRoute: Array.isArray(r.routeJson) && (r.routeJson as unknown[]).length >= 2,
      createdAt: r.createdAt.toISOString(),
    }));
  });
}

/** Delete one of the member's own cardio sessions. */
export async function deleteCardioSession(gymId: string, memberId: string, id: string): Promise<void> {
  await withTenant(gymId, async (tx) => {
    const deleted = await tx
      .delete(cardioSessions)
      .where(and(eq(cardioSessions.id, id), eq(cardioSessions.memberId, memberId)))
      .returning({ id: cardioSessions.id });
    if (!deleted.length) throw new Error("Cardio session not found");
  });
}

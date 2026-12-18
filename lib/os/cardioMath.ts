/**
 * Pure cardio math (safe in client components and node tests).
 * No DB / server imports here.
 */

export type CardioActivity = "run" | "cycle" | "walk";

export type GeoPoint = { lat: number; lng: number; t?: number };

export const CARDIO_ACTIVITIES: CardioActivity[] = ["run", "cycle", "walk"];

export const CARDIO_LABELS: Record<CardioActivity, string> = {
  run: "Run",
  cycle: "Cycle",
  walk: "Walk",
};

/** Approximate energy cost per kg of body weight per km (steady pace). */
export const CARDIO_KCAL_PER_KG_KM: Record<CardioActivity, number> = {
  run: 1.036,
  walk: 0.53,
  cycle: 0.32,
};

const EARTH_RADIUS_KM = 6371.0088;

export function isValidGeoPoint(p: unknown): p is GeoPoint {
  if (!p || typeof p !== "object") return false;
  const { lat, lng } = p as { lat?: unknown; lng?: unknown };
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/** Great-circle distance between two coordinates in kilometres. */
export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Total distance (km) along a GPS route; invalid points are ignored. */
export function routeDistanceKm(points: GeoPoint[]): number {
  if (!Array.isArray(points)) return 0;
  const valid = points.filter(isValidGeoPoint);
  let total = 0;
  for (let i = 1; i < valid.length; i++) {
    total += haversineKm(valid[i - 1], valid[i]);
  }
  return total;
}

/** Estimated calories burned for a distance-based cardio session. */
export function cardioCalories(activity: CardioActivity, weightKg: number, distanceKm: number): number {
  const factor = CARDIO_KCAL_PER_KG_KM[activity];
  if (!factor) return 0;
  if (!Number.isFinite(weightKg) || weightKg <= 0) return 0;
  if (!Number.isFinite(distanceKm) || distanceKm <= 0) return 0;
  return Math.round(weightKg * distanceKm * factor);
}

/** "MM:SS" or "H:MM:SS". */
export function formatDuration(totalSec: number): string {
  const sec = Math.max(0, Math.floor(Number.isFinite(totalSec) ? totalSec : 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function speedKmh(distanceKm: number, durationSec: number): number {
  if (!Number.isFinite(distanceKm) || !Number.isFinite(durationSec) || distanceKm <= 0 || durationSec <= 0) return 0;
  return distanceKm / (durationSec / 3600);
}

/** Pace for run/walk (min/km) or speed for cycle (km/h). */
export function formatPace(activity: CardioActivity, distanceKm: number, durationSec: number): string {
  if (!(distanceKm > 0) || !(durationSec > 0)) return "--";
  if (activity === "cycle") {
    return `${speedKmh(distanceKm, durationSec).toFixed(1)} km/h`;
  }
  const secPerKm = durationSec / distanceKm;
  const m = Math.floor(secPerKm / 60);
  const s = Math.round(secPerKm % 60);
  const carry = s === 60 ? 1 : 0;
  return `${m + carry}:${String(s === 60 ? 0 : s).padStart(2, "0")} /km`;
}

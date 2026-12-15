/**
 * Gym geo-fence for attendance.
 *
 * The member QR token is only rendered when the member's device reports a
 * location inside the gym's radius, so a member can no longer generate a
 * check-in QR from home and hand the token to someone at the gate.
 * (Browser GPS is client-reported, so determined spoofing is still possible —
 * the receptionist seeing the person at the gate remains the final check.)
 */

export type LatLng = { lat: number; lng: number };

export type GymGeo = {
  geoLat: number | null;
  geoLng: number | null;
  geoRadiusM: number;
};

export type GeoFenceResult =
  | { configured: false }
  | { configured: true; inside: boolean; distanceM: number; radiusM: number };

const EARTH_RADIUS_M = 6371000;

export function haversineMeters(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h))));
}

export function parseLatLng(
  latRaw: string | string[] | undefined,
  lngRaw: string | string[] | undefined
): LatLng | null {
  const lat = Number(Array.isArray(latRaw) ? latRaw[0] : latRaw);
  const lng = Number(Array.isArray(lngRaw) ? lngRaw[0] : lngRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

/**
 * `point` is the member device location (null = not provided yet).
 * Unconfigured gyms (no lat/lng saved) report `{ configured: false }` and
 * impose no restriction — enforcement switches on as soon as the owner saves
 * the gym location in Settings.
 */
export function evaluateGeoFence(point: LatLng | null, gym: GymGeo): GeoFenceResult {
  if (gym.geoLat == null || gym.geoLng == null) return { configured: false };
  const radiusM = Math.min(5000, Math.max(50, Math.round(gym.geoRadiusM || 250)));
  if (!point) return { configured: true, inside: false, distanceM: -1, radiusM };
  const distanceM = haversineMeters(point, { lat: gym.geoLat, lng: gym.geoLng });
  return { configured: true, inside: distanceM <= radiusM, distanceM, radiusM };
}

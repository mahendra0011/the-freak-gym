/**
 * Owner-selected attendance methods (Settings → Gym profile).
 * Pure helpers (no DB) so they are unit-testable.
 */
export type AttendanceMethods = {
  /** Member app dynamic QR + gate camera/USB scan. */
  qr: boolean;
  /** Staff search + manual check-in at gate / attendance page. */
  manual: boolean;
  /** Fingerprint/biometric device push (needs DEVICE_SYNC_SECRET env). */
  biometric: boolean;
  /** Restrict the member QR to the gym premises radius (needs saved lat/lng). */
  geoFence: boolean;
};

export const DEFAULT_ATTENDANCE_METHODS: AttendanceMethods = {
  qr: true,
  manual: true,
  biometric: false,
  geoFence: true,
};

export function normalizeAttendanceMethods(raw: unknown): AttendanceMethods {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const pick = (key: keyof AttendanceMethods) =>
    typeof o[key] === "boolean" ? (o[key] as boolean) : DEFAULT_ATTENDANCE_METHODS[key];
  return {
    qr: pick("qr"),
    manual: pick("manual"),
    biometric: pick("biometric"),
    geoFence: pick("geoFence"),
  };
}

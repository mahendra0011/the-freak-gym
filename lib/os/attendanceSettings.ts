/**
 * Owner-selected attendance methods + per-method config (Settings).
 * Pure helpers (no DB) so they are unit-testable.
 *
 * Each method has: ON/OFF toggle (owner), owner-fillable config fields
 * (stored per gym), and server env credentials (never owner-filled — the
 * Integrations page tells the owner to give those to the developer).
 */
export type AttendanceMethods = {
  /** Member app dynamic QR + gate camera/USB scan. */
  qr: boolean;
  /** Staff search + manual check-in at gate / attendance page. */
  manual: boolean;
  /** Face/fingerprint device via bridge API (needs DEVICE_SYNC_SECRET env). */
  biometric: boolean;
  /** Restrict the member QR to the gym premises radius (needs saved lat/lng). */
  geoFence: boolean;
  /** RFID/NFC card tap (USB keyboard-wedge reader at the gate). */
  card: boolean;
  /** Membership ID + PIN at the gate. */
  pin: boolean;
  /**
   * Member self check-in: scan the rotating gate QR with the app, enter the
   * PIN shown, check in from inside the gym geo-fence.
   */
  gateQr: boolean;
};

export const DEFAULT_ATTENDANCE_METHODS: AttendanceMethods = {
  qr: false,
  manual: true,
  biometric: false,
  geoFence: true,
  card: false,
  pin: false,
  gateQr: false,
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
    card: pick("card"),
    pin: pick("pin"),
    gateQr: pick("gateQr"),
  };
}

/* ------------------------------------------------------------------ */
/* Per-method config (owner-filled in Settings)                        */
/* ------------------------------------------------------------------ */

export type QrConfig = {
  /** Seconds a dynamic QR token stays valid (rotates every expirySeconds). */
  expirySeconds: number;
  /** A token can only be used once (enforced by the 2-min duplicate guard). */
  oneTimeUse: boolean;
};

export type FaceConfig = {
  /** Expected device serial — bridge requests with another SN are rejected. */
  deviceSn: string;
  deviceName: string;
  /** Ignore duplicate punches within this many minutes. */
  duplicateMinutes: number;
  /** Delete expired members from the device (bridge script reads this). */
  autoRemoveExpired: boolean;
};

export type CardConfig = {
  readerType: string;
  allowCardReplace: boolean;
};

export type PinConfig = {
  pinLength: number;
  maxAttempts: number;
};

export type AttendanceConfig = {
  qr: QrConfig;
  face: FaceConfig;
  card: CardConfig;
  pin: PinConfig;
};

export const DEFAULT_ATTENDANCE_CONFIG: AttendanceConfig = {
  qr: { expirySeconds: 30, oneTimeUse: true },
  face: { deviceSn: "", deviceName: "Main Gate", duplicateMinutes: 10, autoRemoveExpired: true },
  card: { readerType: "USB (keyboard)", allowCardReplace: true },
  pin: { pinLength: 4, maxAttempts: 5 },
};

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

export function normalizeAttendanceConfig(raw: unknown): AttendanceConfig {
  const root = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const obj = (k: string): Record<string, unknown> =>
    root[k] && typeof root[k] === "object" ? (root[k] as Record<string, unknown>) : {};
  const qr = obj("qr");
  const face = obj("face");
  const card = obj("card");
  const pin = obj("pin");
  const d = DEFAULT_ATTENDANCE_CONFIG;
  return {
    qr: {
      expirySeconds: clampInt(qr.expirySeconds, 15, 300, d.qr.expirySeconds),
      oneTimeUse: typeof qr.oneTimeUse === "boolean" ? qr.oneTimeUse : d.qr.oneTimeUse,
    },
    face: {
      deviceSn: typeof face.deviceSn === "string" ? face.deviceSn.slice(0, 64) : d.face.deviceSn,
      deviceName:
        typeof face.deviceName === "string" && face.deviceName.trim()
          ? face.deviceName.slice(0, 64)
          : d.face.deviceName,
      duplicateMinutes: clampInt(face.duplicateMinutes, 1, 1440, d.face.duplicateMinutes),
      autoRemoveExpired:
        typeof face.autoRemoveExpired === "boolean" ? face.autoRemoveExpired : d.face.autoRemoveExpired,
    },
    card: {
      readerType:
        typeof card.readerType === "string" && card.readerType.trim()
          ? card.readerType.slice(0, 64)
          : d.card.readerType,
      allowCardReplace:
        typeof card.allowCardReplace === "boolean" ? card.allowCardReplace : d.card.allowCardReplace,
    },
    pin: {
      pinLength: clampInt(pin.pinLength, 4, 6, d.pin.pinLength),
      maxAttempts: clampInt(pin.maxAttempts, 3, 20, d.pin.maxAttempts),
    },
  };
}

/** Server env keys each method needs to actually function (owner never fills these). */
export const METHOD_ENV_REQUIREMENTS: Record<string, string[]> = {
  qr: ["SESSION_SECRET"],
  biometric: ["DEVICE_SYNC_SECRET"],
  manual: [],
  geoFence: [],
  card: [],
  pin: [],
  gateQr: ["SESSION_SECRET"],
};

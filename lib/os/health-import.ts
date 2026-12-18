/**
 * Health export parsing for the member wearable import screen (client-safe).
 * Accepts CSV (comma or semicolon) and JSON exports from Apple Health,
 * Health Connect, Fitbit, Garmin, Mi Band, Noise and boAt apps.
 */

export type HealthImportSample = {
  date: string;
  source: string;
  steps: number | null;
  activeKcal: number | null;
  restingHr: number | null;
  sleepHours: number | null;
  distanceKm: number | null;
};

function pick(obj: Record<string, unknown>, keys: string[]): unknown {
  for (const k of Object.keys(obj)) {
    if (keys.includes(k.toLowerCase().replace(/[^a-z]/g, ""))) return obj[k];
  }
  return undefined;
}

function toNum(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

/**
 * YYYY-MM-DD from an export cell. Explicit numeric formats are read as-is;
 * anything else falls back to Date parsing, formatted with the LOCAL calendar
 * fields. toISOString() would shift date-only strings back one day in
 * positive UTC offsets (e.g. "Dec 18, 2026" at midnight IST becomes
 * 2026-12-17T18:30Z).
 */
export function toDate(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  const m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  const m2 = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (m2) return `${m2[3]}-${m2[2].padStart(2, "0")}-${m2[1].padStart(2, "0")}`;
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  return null;
}

/** Parse CSV or JSON export text into health samples (max 366 rows). */
export function parseHealthExport(
  text: string,
  source: string
): { samples: HealthImportSample[]; error?: string } {
  const trimmed = text.trim();
  if (!trimmed) return { samples: [], error: "File is empty" };
  let rows: Record<string, unknown>[] = [];

  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const arr = Array.isArray(parsed)
        ? parsed
        : Array.isArray((parsed as { samples?: unknown }).samples)
          ? (parsed as { samples: unknown[] }).samples
          : Array.isArray((parsed as { data?: unknown }).data)
            ? (parsed as { data: unknown[] }).data
            : [parsed];
      rows = arr.filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === "object");
    } catch {
      return { samples: [], error: "JSON could not be parsed" };
    }
  } else {
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return { samples: [], error: "CSV needs a header row and at least one data row" };
    const delim = (lines[0].match(/;/g)?.length ?? 0) > (lines[0].match(/,/g)?.length ?? 0) ? ";" : ",";
    const headers = lines[0].split(delim).map((h) => h.trim().replace(/^"|"$/g, ""));
    for (const line of lines.slice(1)) {
      const cells = line.split(delim).map((c) => c.trim().replace(/^"|"$/g, ""));
      if (cells.every((c) => c === "")) continue;
      const obj: Record<string, unknown> = {};
      headers.forEach((h, i) => {
        obj[h] = cells[i] ?? "";
      });
      rows.push(obj);
    }
  }

  const samples: HealthImportSample[] = [];
  for (const r of rows.slice(0, 366)) {
    const date = toDate(pick(r, ["date", "day", "datetime", "timestamp", "startdate", "time"]));
    if (!date) continue;
    const s: HealthImportSample = {
      date,
      source,
      steps: toNum(pick(r, ["steps", "stepcount", "totalsteps"])),
      activeKcal: toNum(pick(r, ["activekcal", "activecalories", "calories", "caloriesburned", "kcal", "activeenergy"])),
      restingHr: toNum(pick(r, ["restinghr", "restingheartrate", "restingheartratebpm", "hr", "heartrate"])),
      sleepHours: toNum(pick(r, ["sleephours", "sleep", "sleeptime", "sleepduration", "hourslept"])),
      distanceKm: toNum(pick(r, ["distancekm", "distance", "km", "distanceinkm"])),
    };
    if (s.steps == null && s.activeKcal == null && s.restingHr == null && s.sleepHours == null && s.distanceKm == null) continue;
    samples.push(s);
  }
  if (samples.length === 0) {
    return { samples: [], error: "No rows with a date and steps/sleep/HR were found. Check the column names." };
  }
  return { samples };
}

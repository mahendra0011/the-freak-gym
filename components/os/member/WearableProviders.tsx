"use client";

import { useRef, useState, useTransition } from "react";
import { Check, Link2, Loader2, RefreshCw, Unlink, Upload } from "lucide-react";
import { connectWearableAction, disconnectWearableAction } from "@/app/actions/wellness";
import { cn } from "@/lib/utils";

type Connection = { provider: string; status: string; deviceName: string | null; lastSyncAt: string | null };

const PROVIDERS: { id: string; label: string; source: string; note: string }[] = [
  { id: "apple_health", label: "Apple Health", source: "apple_health", note: "iPhone + Apple Watch. Export steps, sleep, HR and active energy from the Health app." },
  { id: "health_connect", label: "Google Fit / Health Connect", source: "health_connect", note: "Android phones. Export daily data from Health Connect." },
  { id: "fitbit", label: "Fitbit", source: "fitbit", note: "Export your Fitbit account data as CSV or JSON." },
  { id: "garmin", label: "Garmin", source: "garmin", note: "Export Garmin Connect daily totals as CSV or JSON." },
  { id: "mi_band", label: "Mi Band (Xiaomi)", source: "csv", note: "Export from Mi Fitness / Zepp Life as CSV or JSON." },
  { id: "noise", label: "Noise", source: "csv", note: "Export from the NoiseFit app as CSV or JSON." },
  { id: "boat", label: "boAt", source: "csv", note: "Export from the boAt Wearables app as CSV or JSON." },
];

type Sample = {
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

function toDate(v: unknown): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  const m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  const m2 = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (m2) return `${m2[3]}-${m2[2].padStart(2, "0")}-${m2[1].padStart(2, "0")}`;
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return null;
}

/** Parse CSV (comma or semicolon) or JSON array/object export into health samples. */
export function parseHealthExport(text: string, source: string): { samples: Sample[]; error?: string } {
  const trimmed = text.trim();
  if (!trimmed) return { samples: [], error: "File is empty" };
  let rows: Record<string, unknown>[] = [];

  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const arr = Array.isArray(parsed)
        ? parsed
        : Array.isArray((parsed as { samples?: unknown }).samples)
          ? ((parsed as { samples: unknown[] }).samples)
          : Array.isArray((parsed as { data?: unknown }).data)
            ? ((parsed as { data: unknown[] }).data)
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

  const samples: Sample[] = [];
  for (const r of rows.slice(0, 366)) {
    const date = toDate(pick(r, ["date", "day", "datetime", "timestamp", "startdate", "time"]));
    if (!date) continue;
    const s: Sample = {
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

export default function WearableProviders({ connections }: { connections: Connection[] }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pendingProvider, setPendingProvider] = useState<string | null>(null);
  const [activeSource, setActiveSource] = useState<string>("csv");
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [pending, startTransition] = useTransition();

  const byProvider = new Map(connections.map((c) => [c.provider, c]));

  const connect = (id: string) => {
    setError(null);
    setPendingProvider(id);
    startTransition(async () => {
      const res = await connectWearableAction(id, PROVIDERS.find((p) => p.id === id)?.label);
      if (!res.ok) setError(res.error ?? "Could not connect");
      setPendingProvider(null);
    });
  };

  const disconnect = (id: string) => {
    setError(null);
    setPendingProvider(id);
    startTransition(async () => {
      const res = await disconnectWearableAction(id);
      if (!res.ok) setError(res.error ?? "Could not disconnect");
      setPendingProvider(null);
    });
  };

  const onFile = async (file: File | undefined) => {
    setImportMsg(null);
    setError(null);
    if (!file) return;
    if (file.size > 2_500_000) {
      setError("File too large (max 2.5 MB). Export a shorter date range.");
      return;
    }
    setImporting(true);
    try {
      const text = await file.text();
      const source = activeSource === "auto" ? "csv" : activeSource;
      const parsed = parseHealthExport(text, source);
      if (parsed.error) {
        setError(parsed.error);
        return;
      }
      const res = await fetch("/api/v1/wearables/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ samples: parsed.samples.slice(0, 366) }),
      });
      const data = (await res.json().catch(() => null)) as { imported?: number; error?: string } | null;
      if (!res.ok) {
        setError(data?.error || "Import failed");
      } else {
        setImportMsg(`Imported ${data?.imported ?? parsed.samples.length} days. Steps, sleep and HR now feed your recovery score.`);
        if (activeSource !== "auto" && !byProvider.has(activeSource)) {
          const prov = PROVIDERS.find((p) => p.source === activeSource || p.id === activeSource);
          if (prov) await connectWearableAction(prov.id, prov.label);
        }
      }
    } catch {
      setError("Could not read the file. Use a CSV or JSON export.");
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <section className="rounded-2xl border border-os-line bg-os-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link2 className="h-4 w-4 text-os-accent" />
        <h2 className="text-[13px] font-semibold text-os-text">Health sync providers</h2>
        <span className="ml-auto rounded-full border border-os-line bg-os-raised px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-os-muted">
          Export + import mode
        </span>
      </div>
      <p className="mt-1 text-[11.5px] leading-relaxed text-os-muted">
        Direct cloud sign-in for Apple Health, Google Fit / Health Connect, Fitbit and Garmin needs provider developer credentials that this
        gym has not enabled yet. Until then, connect your device below and import its CSV or JSON export - your streak, recovery score,
        gym-synced diet and the 10K Steps Challenge all use the imported data.
      </p>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {PROVIDERS.map((p) => {
          const conn = byProvider.get(p.id);
          const isConnected = conn?.status === "connected";
          const busyRow = pending && pendingProvider === p.id;
          return (
            <div key={p.id} className={cn("rounded-xl border p-3", isConnected ? "border-os-success/40 bg-os-success/5" : "border-os-line bg-os-raised/40")}>
              <div className="flex items-center gap-2">
                <p className="text-[12px] font-semibold text-os-text">{p.label}</p>
                {isConnected && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-os-success/40 bg-os-success/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-os-success">
                    <Check className="h-2.5 w-2.5" /> Connected
                  </span>
                )}
                <div className="ml-auto">
                  {isConnected ? (
                    <button
                      type="button"
                      onClick={() => disconnect(p.id)}
                      disabled={busyRow}
                      className="inline-flex items-center gap-1 rounded-lg border border-os-line px-2 py-1 text-[10.5px] font-semibold text-os-muted hover:border-os-danger/40 hover:text-os-danger disabled:opacity-50"
                    >
                      {busyRow ? <Loader2 className="h-3 w-3 animate-spin" /> : <Unlink className="h-3 w-3" />} Disconnect
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => connect(p.id)}
                      disabled={busyRow}
                      className="inline-flex items-center gap-1 rounded-lg border border-os-accent/40 bg-os-accent/10 px-2 py-1 text-[10.5px] font-semibold text-os-accent disabled:opacity-50"
                    >
                      {busyRow ? <Loader2 className="h-3 w-3 animate-spin" /> : <Link2 className="h-3 w-3" />} Connect
                    </button>
                  )}
                </div>
              </div>
              <p className="mt-1 text-[10.5px] leading-relaxed text-os-muted">{p.note}</p>
              {isConnected && (
                <p className="mt-1 text-[10px] text-os-muted">
                  {conn?.deviceName ? `${conn.deviceName} - ` : ""}
                  {conn?.lastSyncAt ? `Last sync ${conn.lastSyncAt.slice(0, 10)}` : "Not synced yet"}
                </p>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-3 rounded-xl border border-os-line bg-os-raised/40 p-3">
        <p className="text-[11px] font-bold uppercase tracking-wider text-os-muted">Import export file (CSV or JSON)</p>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
          <select
            value={activeSource}
            onChange={(e) => setActiveSource(e.target.value)}
            className="h-9 rounded-xl border border-os-line bg-os-inset px-3 text-[12px] text-os-text outline-none focus:border-os-accent/50"
          >
            <option value="csv">Generic / Mi Band / Noise / boAt (csv)</option>
            <option value="apple_health">Apple Health</option>
            <option value="health_connect">Health Connect / Google Fit</option>
            <option value="fitbit">Fitbit</option>
            <option value="garmin">Garmin</option>
          </select>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.json,.txt,text/csv,application/json"
            className="hidden"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={importing}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-os-accent px-4 text-[12px] font-semibold text-[#031018] hover:bg-os-accent-strong disabled:opacity-50"
          >
            {importing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            {importing ? "Importing..." : "Choose export file"}
          </button>
          <span className="inline-flex items-center gap-1 text-[10.5px] text-os-muted">
            <RefreshCw className="h-3 w-3" /> Columns: date, steps, activeKcal, restingHr, sleepHours, distanceKm
          </span>
        </div>
        {importMsg && <p className="mt-2 text-[11px] text-os-success">{importMsg}</p>}
        {error && <p className="mt-2 text-[11px] text-os-danger">{error}</p>}
        <p className="mt-2 text-[10.5px] leading-relaxed text-os-muted">
          Phone shortcuts (Apple Shortcuts / Health Connect bridge) can also POST daily samples to <code>/api/v1/wearables/import</code>{" "}
          with the same schema.
        </p>
      </div>
    </section>
  );
}

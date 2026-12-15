"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Filter, RotateCcw, Search } from "lucide-react";
import type { AttendanceFilter, AttendancePeriod } from "@/lib/os/attendance";

const FIELD =
  "h-9 rounded-lg border border-white/10 bg-[#05070a] px-2.5 text-[12px] text-white outline-none transition focus:border-[#0a8cff]/60";

export default function AttendanceFilters({
  initial,
  batches,
}: {
  initial: AttendanceFilter;
  batches: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [period, setPeriod] = useState<AttendancePeriod>(initial.period ?? "today");
  const [from, setFrom] = useState(initial.from ?? "");
  const [to, setTo] = useState(initial.to ?? "");
  const [method, setMethod] = useState(initial.method ?? "all");
  const [state, setState] = useState<"all" | "inside" | "out">(initial.state ?? "all");
  const [batchId, setBatchId] = useState(initial.batchId ?? "all");
  const [absentDays, setAbsentDays] = useState(String(initial.absentDays ?? 7));
  const [q, setQ] = useState(initial.q ?? "");

  const apply = (next?: Partial<{
    period: AttendancePeriod;
    from: string;
    to: string;
    method: string;
    state: "all" | "inside" | "out";
    batchId: string;
    absentDays: string;
    q: string;
  }>) => {
    const p = next?.period ?? period;
    const f = next?.from ?? from;
    const t = next?.to ?? to;
    const m = next?.method ?? method;
    const s = next?.state ?? state;
    const b = next?.batchId ?? batchId;
    const ad = next?.absentDays ?? absentDays;
    const search = next?.q ?? q;

    const params = new URLSearchParams();
    if (p && p !== "today") params.set("period", p);
    if (p === "custom" && f) params.set("from", f);
    if (p === "custom" && t) params.set("to", t);
    if (m && m !== "all") params.set("method", m);
    if (s && s !== "all") params.set("state", s);
    if (b && b !== "all") params.set("batchId", b);
    if (ad && ad !== "7") params.set("absentDays", ad);
    if (search.trim()) params.set("q", search.trim());

    const qs = params.toString();
    router.push(qs ? `/owner/attendance?${qs}` : "/owner/attendance");
  };

  const reset = () => {
    setPeriod("today");
    setFrom("");
    setTo("");
    setMethod("all");
    setState("all");
    setBatchId("all");
    setAbsentDays("7");
    setQ("");
    router.push("/owner/attendance");
  };

  const hasFilters =
    period !== "today" ||
    method !== "all" ||
    state !== "all" ||
    batchId !== "all" ||
    absentDays !== "7" ||
    q.trim().length > 0;

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#0a0e13] p-3.5">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="inline-flex items-center gap-1.5 pr-1 text-[11px] font-semibold tracking-wider text-white/45 uppercase">
          <Filter className="h-3.5 w-3.5 text-[#0a8cff]" />
          Filters
        </div>

        <select
          aria-label="Date period"
          value={period}
          onChange={(e) => {
            const val = e.target.value as AttendancePeriod;
            setPeriod(val);
            if (val !== "custom") apply({ period: val });
          }}
          className={FIELD}
        >
          <option value="today">Today</option>
          <option value="yesterday">Yesterday</option>
          <option value="7d">Last 7 days</option>
          <option value="month">This month</option>
          <option value="custom">Custom range</option>
        </select>

        {period === "custom" && (
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="date"
              aria-label="From date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className={FIELD}
            />
            <span className="text-[11px] text-white/40">to</span>
            <input
              type="date"
              aria-label="To date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className={FIELD}
            />
            <button
              type="button"
              onClick={() => apply({ period: "custom", from, to })}
              className="h-9 rounded-lg bg-[#0a8cff] px-3 text-[12px] font-semibold text-white transition hover:bg-[#0a8cff]/90"
            >
              Apply
            </button>
          </div>
        )}

        <select
          aria-label="Check-in method"
          value={method}
          onChange={(e) => {
            setMethod(e.target.value);
            apply({ method: e.target.value });
          }}
          className={FIELD}
        >
          <option value="all">All methods</option>
          <option value="qr">App QR</option>
          <option value="gateqr">Gate QR</option>
          <option value="manual">Manual</option>
          <option value="face">Face / Biometric</option>
          <option value="card">RFID Card</option>
          <option value="pin">PIN</option>
          <option value="geo">Geo-fence</option>
        </select>

        <select
          aria-label="Check-in status"
          value={state}
          onChange={(e) => {
            const val = e.target.value as "all" | "inside" | "out";
            setState(val);
            apply({ state: val });
          }}
          className={FIELD}
        >
          <option value="all">All (In &amp; Out)</option>
          <option value="inside">Inside now</option>
          <option value="out">Checked out</option>
        </select>

        {batches.length > 0 && (
          <select
            aria-label="Batch"
            value={batchId}
            onChange={(e) => {
              setBatchId(e.target.value);
              apply({ batchId: e.target.value });
            }}
            className={FIELD}
          >
            <option value="all">All batches</option>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}

        <select
          aria-label="Absent threshold"
          value={absentDays}
          onChange={(e) => {
            setAbsentDays(e.target.value);
            apply({ absentDays: e.target.value });
          }}
          className={FIELD}
        >
          <option value="3">Absent: 3+ days</option>
          <option value="7">Absent: 7+ days</option>
          <option value="14">Absent: 14+ days</option>
          <option value="30">Absent: 30+ days</option>
        </select>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            apply({ q });
          }}
          className="flex items-center gap-1.5"
        >
          <label className="relative flex items-center">
            <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-white/35" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search log..."
              className="h-9 w-36 rounded-lg border border-white/10 bg-[#05070a] pl-8 pr-2.5 text-[12px] text-white placeholder:text-white/30 outline-none focus:border-[#0a8cff]/60"
            />
          </label>
        </form>

        {hasFilters && (
          <button
            type="button"
            onClick={reset}
            className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 text-[12px] font-medium text-white/70 transition hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
        )}
      </div>
    </div>
  );
}

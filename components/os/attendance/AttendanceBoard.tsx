"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  LogIn,
  LogOut,
  MessageCircle,
  MonitorSmartphone,
  Search,
  UserX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDateIST, formatTimeIST } from "@/lib/os/format";
import { bulkCheckOutAction, manualCheckInAction, checkOutAction } from "@/app/actions/attendance";
import type {
  AbsentRow,
  AttendanceFilter,
  AttendanceRow,
  MemberOption,
} from "@/lib/os/attendance";
import AttendanceFilters from "./AttendanceFilters";

function formatDuration(checkInIso: string, checkOutIso: string | null): string {
  const start = new Date(checkInIso).getTime();
  const end = checkOutIso ? new Date(checkOutIso).getTime() : Date.now();
  const mins = Math.max(1, Math.round((end - start) / 60000));
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export default function AttendanceBoard({
  today,
  absent,
  memberOptions,
  batches = [],
  filter = {},
  periodLabel = "Today",
  insideCount = 0,
  absentDays = 7,
  demo = false,
  manualEnabled = true,
}: {
  today: AttendanceRow[];
  absent: AbsentRow[];
  memberOptions: MemberOption[];
  batches?: { id: string; name: string }[];
  filter?: AttendanceFilter;
  periodLabel?: string;
  insideCount?: number;
  absentDays?: number;
  demo?: boolean;
  manualEnabled?: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const exportHref = useMemo(() => {
    const sp = new URLSearchParams();
    if (filter.period) sp.set("period", filter.period);
    if (filter.from) sp.set("from", filter.from);
    if (filter.to) sp.set("to", filter.to);
    if (filter.method) sp.set("method", filter.method);
    if (filter.state) sp.set("state", filter.state);
    if (filter.batchId) sp.set("batchId", filter.batchId);
    if (filter.q) sp.set("q", filter.q);
    const qs = sp.toString();
    return qs ? `/api/v1/attendance/export?${qs}` : "/api/v1/attendance/export";
  }, [filter]);

  const handleBulkOut = () => {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const res = await bulkCheckOutAction();
      if (res.ok) {
        setNotice(`Checked out ${res.count ?? 0} inside member(s).`);
        router.refresh();
      } else {
        setError(res.error ?? "Bulk check-out failed");
      }
    });
  };

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return memberOptions
      .filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          (m.phone ?? "").includes(q) ||
          m.memberCode.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [query, memberOptions]);

  const run = (id: string, fn: () => Promise<{ ok: boolean; error?: string }>) => {
    setError(null);
    setBusyId(id);
    startTransition(async () => {
      const res = await fn();
      setBusyId(null);
      if (res.ok) router.refresh();
      else setError(res.error ?? "Something went wrong. Please try again");
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={exportHref}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2 text-[12px] font-semibold text-white/80 transition hover:border-[#0a8cff]/40 hover:text-white"
          >
            <Download className="h-3.5 w-3.5 text-[#0a8cff]" /> Export CSV
          </a>
          {insideCount > 0 && (
            <button
              type="button"
              disabled={pending}
              onClick={handleBulkOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3.5 py-2 text-[12px] font-semibold text-amber-300 transition hover:bg-amber-400/20 disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" /> Check out all ({insideCount})
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/owner/staff"
            className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-2 text-[12px] font-semibold text-white/70 transition hover:text-white"
          >
            <MonitorSmartphone className="h-4 w-4" /> Staff attendance &amp; checklist
          </Link>
          <Link
            href="/owner/attendance/gate"
            className="inline-flex items-center gap-2 rounded-lg border border-[#00e676]/30 bg-[#00e676]/10 px-4 py-2 text-[12px] font-semibold text-[#7dffb8] transition hover:bg-[#00e676]/20"
          >
            <MonitorSmartphone className="h-4 w-4" /> Open gate screen (QR)
          </Link>
        </div>
      </div>

      {notice && (
        <p className="rounded-lg border border-[#00e676]/25 bg-[#00e676]/10 px-3.5 py-2 text-[12px] text-[#7dffb8]">
          {notice}
        </p>
      )}

      <AttendanceFilters initial={filter} batches={batches} />

      <div className="grid gap-4 lg:grid-cols-3">
      {/* Manual check-in (hidden when the owner disables it in Settings) */}
      {manualEnabled ? (
      <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] lg:col-span-1">
        <div className="flex items-center gap-2 border-b border-white/[0.07] px-4 py-3.5">
          <LogIn className="h-4 w-4 text-[#0a8cff]" />
          <h2 className="font-accent text-[11px] font-bold tracking-[0.18em] text-white/70 uppercase">
            Manual Check-in
          </h2>
        </div>

        <div className="p-4">
          <label className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-white/30" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              type="search"
              placeholder="Name, phone or member ID…"
              className="h-9 w-full rounded-lg border border-white/[0.08] bg-white/[0.03] pl-9 pr-3 text-[13px] text-white placeholder:text-white/30 focus:border-[#0a8cff]/50 focus:outline-none"
            />
          </label>

          <div className="mt-3 space-y-1.5">
            {query.trim().length < 2 ? (
              <p className="px-1 py-3 text-[11px] text-white/30">
                Type at least 2 letters.
              </p>
            ) : results.length === 0 ? (
              <p className="px-1 py-3 text-[11px] text-white/30">No member found.</p>
            ) : (
              results.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-semibold text-white">{m.name}</p>
                    <p className="text-[10px] text-white/35">
                      {m.memberCode}
                      {m.phone ? ` · ${m.phone}` : ""}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    disabled={pending && busyId === m.id}
                    onClick={() => run(m.id, () => manualCheckInAction(m.id))}
                  >
                    Check in
                  </Button>
                </div>
              ))
            )}
          </div>

          {error && (
            <p className="mt-3 rounded-lg border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 px-3 py-2 text-[11px] text-[#ff8a8a]">
              {error}
            </p>
          )}

          <p className="mt-4 text-[10px] leading-relaxed text-white/25">
            Members can also scan their dynamic QR at the Gate Screen — manual entry here works the same way.
          </p>
        </div>
      </div>
      ) : (
        <div className="rounded-xl border border-dashed border-white/[0.1] bg-white/[0.015] px-5 py-10 text-center lg:col-span-1">
          <LogIn className="mx-auto mb-2 h-6 w-6 text-white/25" />
          <p className="text-[12px] leading-relaxed text-white/45">
            Manual check-in is turned off in Settings. Members check in with their QR at
            the gate screen.
          </p>
        </div>
      )}

      {/* Today's list */}
      <div className="rounded-xl border border-white/[0.07] bg-[#0a0e13] lg:col-span-2">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-[#0a8cff]" />
            <h2 className="font-accent text-[11px] font-bold tracking-[0.18em] text-white/70 uppercase">
              Attendance Log · {periodLabel}
            </h2>
          </div>
          <span className="text-[10px] text-white/35">{today.length} entries</span>
        </div>

        {today.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <CheckCircle2 className="h-6 w-6 text-white/20" />
            <p className="mt-3 text-sm font-semibold text-white/55">No check-ins match these filters</p>
            <p className="mt-1 text-[11px] text-white/30">Try changing the date range, method, or check in a member from the left panel.</p>
          </div>
        ) : (
          <ul className="divide-y divide-white/[0.05]">
            {today.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                {row.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={row.photoUrl}
                    alt={row.memberName}
                    className="h-8 w-8 shrink-0 rounded-full border border-[#0a8cff]/30 object-cover"
                  />
                ) : (
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-[11px] font-bold text-white/55">
                    {row.memberName
                      .split(" ")
                      .map((p) => p[0])
                      .slice(0, 2)
                      .join("")}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/owner/members/${row.memberId}`}
                      className="truncate text-[13px] font-semibold text-white hover:text-[#7cc4ff]"
                    >
                      {row.memberName}
                    </Link>
                    {row.batchName && (
                      <span className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-px text-[9px] font-medium text-white/55">
                        {row.batchName}
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] text-white/35">
                    {row.memberCode} · {formatDateIST(row.checkIn.slice(0, 10))} · in {formatTimeIST(row.checkIn)}
                    {row.checkOut ? ` · out ${formatTimeIST(row.checkOut)}` : ""} · {row.method.toUpperCase()}
                  </p>
                </div>

                <span className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10px] text-white/55 tabular-nums">
                  <Clock className="h-3 w-3 text-[#0a8cff]" />
                  {formatDuration(row.checkIn, row.checkOut)}
                  {!row.checkOut ? " inside" : ""}
                </span>

                {row.checkOut ? (
                  <span className="rounded-md border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10px] text-white/40">
                    Done
                  </span>
                ) : (
                  <>
                    <span className="flex items-center gap-1 rounded-md border border-[#00e676]/25 bg-[#00e676]/10 px-2 py-0.5 text-[10px] font-semibold text-[#7dffb8]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#00e676]" /> Inside
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={pending && busyId === row.id}
                      onClick={() => run(row.id, () => checkOutAction(row.id))}
                    >
                      <LogOut className="h-3.5 w-3.5" /> Check out
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Absent list */}
      <div id="absent" className="rounded-xl border border-white/[0.07] bg-[#0a0e13] lg:col-span-3">
        <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <UserX className="h-4 w-4 text-amber-400" />
            <h2 className="font-accent text-[11px] font-bold tracking-[0.18em] text-white/70 uppercase">
              Absent {absentDays}+ days
            </h2>
          </div>
          <span className="text-[10px] text-white/35">{absent.length} members</span>
        </div>

        {absent.length === 0 ? (
          <p className="px-4 py-8 text-center text-[12px] text-white/30">
            All active members are coming and going 👍
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[13px]">
              <thead className="text-[10px] tracking-wide text-white/35 uppercase">
                <tr className="border-b border-white/[0.05]">
                  <th className="px-4 py-2.5 font-medium">Member</th>
                  <th className="px-4 py-2.5 font-medium">Last visit</th>
                  <th className="px-4 py-2.5 font-medium">Gone</th>
                  <th className="px-4 py-2.5 font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {absent.map((m) => (
                  <tr key={m.id} className="transition-colors hover:bg-white/[0.02]">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-white">{m.name}</p>
                      <p className="text-[10px] text-white/35">
                        {m.memberCode}
                        {m.phone ? ` · +91 ${m.phone}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-os-muted tabular-nums">
                      {m.lastCheckIn ? formatDateIST(m.lastCheckIn.slice(0, 10)) : "Never"}
                    </td>
                    <td className="px-4 py-3">
                      <span className="os-badge os-badge-warning tabular-nums">
                        {m.daysSince === null ? "No visits" : `${m.daysSince} days`}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {m.phone ? (
                        <a
                          href={`https://wa.me/91${m.phone}?text=${encodeURIComponent(
                            `Hi ${m.name.split(" ")[0]}! We haven't seen you at the gym in a while. Come in today, your plan is ready 💪 — THE FREAK GYM`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-[#00e676]/30 bg-[#00e676]/10 px-2.5 py-1 text-[11px] font-semibold text-[#7dffb8] transition hover:bg-[#00e676]/20"
                        >
                          <MessageCircle className="h-3 w-3" /> WhatsApp
                        </a>
                      ) : (
                        <span className="text-[10px] text-white/25">No phone</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {demo && (
        <p className="text-[10px] text-white/30">
          Demo data · real attendance will appear once DATABASE_URL is connected.
        </p>
      )}
      </div>
    </div>
  );
}

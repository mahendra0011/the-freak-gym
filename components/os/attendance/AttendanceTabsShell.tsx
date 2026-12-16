"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Clock, ShieldCheck, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatTimeIST } from "@/lib/os/format";
import type {
  AbsentRow,
  AttendanceFilter,
  AttendanceRow,
  CalendarCheckinRow,
  MemberOption,
} from "@/lib/os/attendance";
import type { StaffRow } from "@/lib/os/staff";
import AttendanceBoard from "./AttendanceBoard";

type TabId = "checkin" | "staff" | "calendar";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function shiftMonth(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split("-");
  const d = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default function AttendanceTabsShell({
  initialTab = "checkin",
  monthKey,
  todayDateKey,
  calendarRows,
  staffRows,
  today,
  absent,
  memberOptions,
  batches,
  filter,
  periodLabel,
  insideCount,
  absentDays,
  demo,
  manualEnabled,
}: {
  initialTab?: TabId;
  monthKey: string;
  todayDateKey: string;
  calendarRows: CalendarCheckinRow[];
  staffRows: StaffRow[];
  today: AttendanceRow[];
  absent: AbsentRow[];
  memberOptions: MemberOption[];
  batches: { id: string; name: string }[];
  filter: AttendanceFilter;
  periodLabel: string;
  insideCount: number;
  absentDays: number;
  demo: boolean;
  manualEnabled: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>(initialTab);
  const [selectedDate, setSelectedDate] = useState<string>(
    todayDateKey.startsWith(monthKey) ? todayDateKey : `${monthKey}-01`
  );

  const [year, monthNum] = monthKey.split("-").map(Number);
  const daysInMonth = new Date(year, monthNum, 0).getDate();
  const firstJsDay = new Date(year, monthNum - 1, 1).getDay(); // 0=Sun..6=Sat
  const leadingBlanks = (firstJsDay + 6) % 7; // Mon=0..Sun=6

  const monthTitle = new Date(year, monthNum - 1, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  const byDate = useMemo(() => {
    const map = new Map<string, CalendarCheckinRow[]>();
    for (const r of calendarRows) {
      const list = map.get(r.date) ?? [];
      list.push(r);
      map.set(r.date, list);
    }
    return map;
  }, [calendarRows]);

  const busiestCount = useMemo(() => {
    let max = 0;
    for (const list of byDate.values()) {
      if (list.length > max) max = list.length;
    }
    return max;
  }, [byDate]);

  const heatClass = (count: number) => {
    if (count <= 0) return "bg-os-surface-inset/70 text-os-muted";
    const ratio = busiestCount > 0 ? count / busiestCount : 1;
    if (ratio >= 0.85) return "bg-[#004d54] text-white";
    if (ratio >= 0.55) return "bg-[#007a84] text-white";
    if (ratio >= 0.3) return "bg-[#00a8b5] text-white";
    return "bg-[#7ee3ec] text-[#05353a]";
  };

  const selectedRows = byDate.get(selectedDate) ?? [];
  const selectedLabel = useMemo(() => {
    const [sy, sm, sd] = selectedDate.split("-").map(Number);
    if (!sy || !sm || !sd) return selectedDate;
    return new Date(sy, sm - 1, sd).toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
    });
  }, [selectedDate]);

  const navigateMonth = (delta: number) => {
    const next = shiftMonth(monthKey, delta);
    setSelectedDate(todayDateKey.startsWith(next) ? todayDateKey : `${next}-01`);
    router.push(`/owner/attendance?tab=calendar&month=${next}`);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1 border-b border-os-line">
        {(
          [
            { id: "checkin", label: "Check in" },
            { id: "staff", label: "Staff" },
            { id: "calendar", label: "Calendar" },
          ] as const
        ).map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={cn(
                "-mb-px border-b-2 px-4 py-2.5 text-[13px] font-medium transition-colors",
                active
                  ? "border-os-accent bg-os-surface-inset/50 text-os-text"
                  : "border-transparent text-os-muted hover:text-os-text"
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === "checkin" && (
        <AttendanceBoard
          today={today}
          absent={absent}
          memberOptions={memberOptions}
          batches={batches}
          filter={filter}
          periodLabel={periodLabel}
          insideCount={insideCount}
          absentDays={absentDays}
          demo={demo}
          manualEnabled={manualEnabled}
        />
      )}

      {tab === "staff" && (
        <div className="rounded-2xl border border-os-line bg-os-surface">
          <div className="flex items-center justify-between border-b border-os-line px-5 py-4">
            <div>
              <h2 className="text-[14px] font-semibold text-os-text">Staff attendance &amp; hours</h2>
              <p className="text-[11px] text-os-muted">
                Active trainers &amp; reception staff logged hours this month.
              </p>
            </div>
            <Link href="/owner/staff" className="os-btn os-btn-secondary os-btn-sm">
              <Users className="h-3.5 w-3.5" /> Manage staff
            </Link>
          </div>
          {staffRows.length === 0 ? (
            <div className="px-5 py-10 text-center text-[13px] text-os-muted">
              No staff members added yet.
            </div>
          ) : (
            <div className="divide-y divide-os-line">
              {staffRows.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-[13px] font-semibold text-os-text">{s.name}</p>
                      <span className="os-badge os-badge-muted capitalize">{s.preset}</span>
                      {!s.isActive && <span className="os-badge os-badge-danger">Inactive</span>}
                    </div>
                    <p className="mt-0.5 text-[11px] text-os-muted">
                      {s.phone || s.email || "No contact"}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-[12px]">
                    <span className="inline-flex items-center gap-1.5 text-os-muted tabular-nums">
                      <Clock className="h-3.5 w-3.5 text-os-accent" />
                      {s.hoursThisMonth}h this month
                    </span>
                    <span className="inline-flex items-center gap-1 text-os-success">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {s.accessLevel}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "calendar" && (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="rounded-2xl border border-os-line bg-os-surface p-5 lg:col-span-7">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => navigateMonth(-1)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-os-muted hover:bg-os-surface-inset hover:text-os-text"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="text-center">
                <p className="text-[15px] font-semibold text-os-text">{monthTitle}</p>
                <p className="text-[11px] text-os-muted tabular-nums">
                  {calendarRows.length} check-ins · busiest day {busiestCount}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateMonth(1)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-os-muted hover:bg-os-surface-inset hover:text-os-text"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-7 gap-2 text-center text-[11px] font-medium text-os-muted">
              {WEEKDAYS.map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
            </div>

            <div className="mt-1 grid grid-cols-7 gap-2">
              {Array.from({ length: leadingBlanks }).map((_, i) => (
                <div key={`blank-${i}`} className="h-14 rounded-xl" />
              ))}
              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const day = idx + 1;
                const dateKey = `${monthKey}-${String(day).padStart(2, "0")}`;
                const count = byDate.get(dateKey)?.length ?? 0;
                const isSelected = selectedDate === dateKey;
                return (
                  <button
                    key={dateKey}
                    type="button"
                    onClick={() => setSelectedDate(dateKey)}
                    className={cn(
                      "relative flex h-14 flex-col justify-between rounded-xl p-2 text-left transition-all",
                      heatClass(count),
                      isSelected && "ring-2 ring-os-accent ring-offset-1 ring-offset-os-surface"
                    )}
                  >
                    <span className="text-[11px] font-medium tabular-nums">{day}</span>
                    {count > 0 && (
                      <span className="self-end text-[12px] font-bold tabular-nums">{count}</span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex items-center justify-end gap-1.5 text-[11px] text-os-muted">
              <span>Fewer</span>
              <span className="h-3 w-3 rounded-xs bg-os-surface-inset/70" />
              <span className="h-3 w-3 rounded-xs bg-[#7ee3ec]" />
              <span className="h-3 w-3 rounded-xs bg-[#00a8b5]" />
              <span className="h-3 w-3 rounded-xs bg-[#007a84]" />
              <span className="h-3 w-3 rounded-xs bg-[#004d54]" />
              <span>More</span>
            </div>
          </div>

          <div className="rounded-2xl border border-os-line bg-os-surface p-5 lg:col-span-5">
            <h3 className="text-[14px] font-semibold text-os-text">{selectedLabel}</h3>
            {selectedRows.length === 0 ? (
              <p className="mt-3 text-[13px] text-os-muted">No check-ins on this day.</p>
            ) : (
              <div className="mt-3 divide-y divide-os-line">
                {selectedRows.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <Link
                        href={`/owner/members/${r.memberId}`}
                        className="truncate text-[13px] font-medium text-os-text hover:text-os-accent"
                      >
                        {r.memberName}
                      </Link>
                      <p className="text-[11px] text-os-muted">
                        #{r.memberCode} · {r.method.toUpperCase()}
                      </p>
                    </div>
                    <span className="text-[12px] font-medium text-os-text tabular-nums">
                      {formatTimeIST(r.checkIn)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

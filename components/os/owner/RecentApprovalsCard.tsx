"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock, Search } from "lucide-react";
import type { RecentApprovalRow } from "@/lib/os/members";

function formatDateTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  });
}

type DateFilter = "all" | "today" | "7d" | "30d";

export default function RecentApprovalsCard({
  items,
}: {
  items: RecentApprovalRow[];
}) {
  const [query, setQuery] = useState("");
  const [dateFilter, setDateFilter] = useState<DateFilter>("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const now = Date.now();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    return items.filter((item) => {
      if (q) {
        const hay = `${item.name} ${item.memberCode} ${item.phone ?? ""} ${item.planName ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (dateFilter !== "all") {
        const ts = new Date(item.approvedAt).getTime();
        if (Number.isNaN(ts)) return false;
        if (dateFilter === "today" && ts < todayStart.getTime()) return false;
        if (dateFilter === "7d" && now - ts > 7 * 86_400_000) return false;
        if (dateFilter === "30d" && now - ts > 30 * 86_400_000) return false;
      }

      return true;
    });
  }, [items, query, dateFilter]);

  return (
    <section className="rounded-xl border border-os-border bg-os-card p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold text-os-text">Recent Approvals</h2>
          <span className="rounded-full bg-os-surface px-2 py-0.5 text-[11px] font-medium text-os-muted">
            {filtered.length} / {items.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-os-muted" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, phone, code..."
              className="h-8 w-48 rounded-lg border border-os-border bg-os-surface pl-8 pr-2.5 text-xs text-os-text placeholder:text-os-muted focus:border-os-accent focus:outline-none"
            />
          </div>

          <div className="inline-flex rounded-lg border border-os-border bg-os-surface p-0.5">
            {(
              [
                { id: "all", label: "All" },
                { id: "today", label: "Today" },
                { id: "7d", label: "7D" },
                { id: "30d", label: "30D" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setDateFilter(f.id)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                  dateFilter === f.id
                    ? "bg-os-accent text-white"
                    : "text-os-muted hover:text-os-text"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="py-6 text-center text-xs text-os-muted">
          {items.length === 0
            ? "No recent approvals yet."
            : "No approvals match your current filter."}
        </p>
      ) : (
        <div className="divide-y divide-os-border">
          {filtered.map((item) => (
            <div
              key={item.memberId}
              className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Link
                    href={`/owner/members/${item.memberId}`}
                    className="truncate text-sm font-medium text-os-text hover:text-os-accent hover:underline"
                  >
                    {item.name}
                  </Link>
                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400">
                    Approved
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-os-muted">
                  {item.memberCode}
                  {item.phone ? ` · ${item.phone}` : ""}
                  {item.planName ? ` · ${item.planName}` : ""}
                  {item.paidAmount ? ` · ₹${item.paidAmount}` : ""}
                </p>
              </div>

              <div className="flex items-center gap-1.5 text-xs text-os-muted">
                <Clock className="h-3.5 w-3.5 text-os-muted" />
                <span>{formatDateTime(item.approvedAt)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

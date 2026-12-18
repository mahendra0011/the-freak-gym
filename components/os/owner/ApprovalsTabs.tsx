"use client";

import { useState, type ReactNode } from "react";

export default function ApprovalsTabs({
  pendingCount,
  recentCount,
  pendingContent,
  recentContent,
}: {
  pendingCount: number;
  recentCount: number;
  pendingContent: ReactNode;
  recentContent: ReactNode;
}) {
  const [tab, setTab] = useState<"pending" | "recent">("pending");

  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-xl border border-os-border bg-os-card p-1">
        <button
          type="button"
          onClick={() => setTab("pending")}
          className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
            tab === "pending"
              ? "bg-os-accent text-white shadow-sm"
              : "text-os-muted hover:text-os-text"
          }`}
        >
          <span>Pending Approvals</span>
          <span
            className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
              tab === "pending"
                ? "bg-white/20 text-white"
                : "bg-os-surface text-os-muted"
            }`}
          >
            {pendingCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setTab("recent")}
          className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
            tab === "recent"
              ? "bg-os-accent text-white shadow-sm"
              : "text-os-muted hover:text-os-text"
          }`}
        >
          <span>Recent Approvals</span>
          <span
            className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
              tab === "recent"
                ? "bg-white/20 text-white"
                : "bg-os-surface text-os-muted"
            }`}
          >
            {recentCount}
          </span>
        </button>
      </div>

      {tab === "pending" ? pendingContent : recentContent}
    </div>
  );
}

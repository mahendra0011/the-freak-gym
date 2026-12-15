"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, Loader2 } from "lucide-react";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/app/actions/notifications";
import { cn } from "@/lib/utils";

type Row = { id: string; title: string; body: string | null; read: boolean; createdAt: string };

function when(iso: string) {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export default function NotificationsPanel({ rows }: { rows: Row[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [local, setLocal] = useState(rows);
 // Layout AutoRefresh delivers fresh rows as props — re-sync (keeping any
 // optimistic read-state) so new notifications appear without navigation.
 useEffect(() => {
  setLocal((prev) => {
    const readIds = new Set(prev.filter((r) => r.read).map((r) => r.id));
    return rows.map((r) => (readIds.has(r.id) ? { ...r, read: true } : r));
  });
 }, [rows]);
  const unread = local.filter((r) => !r.read).length;

  const markOne = (id: string) => {
    setLocal((prev) => prev.map((r) => (r.id === id ? { ...r, read: true } : r)));
    startTransition(async () => {
      await markNotificationReadAction(id);
      router.refresh();
    });
  };

  const markAll = () => {
    setLocal((prev) => prev.map((r) => ({ ...r, read: true })));
    startTransition(async () => {
      await markAllNotificationsReadAction();
      router.refresh();
    });
  };

  return (
    <section className="rounded-2xl border border-os-line bg-os-surface">
      <div className="flex items-center gap-2 border-b border-os-line px-4 py-3">
        <Bell className="h-4 w-4 text-os-accent" />
        <h2 className="text-[13px] font-semibold text-os-text">Notifications</h2>
        <span className="rounded-full bg-os-raised px-2 py-0.5 text-[10px] font-semibold text-os-muted">
          {unread} unread
        </span>
        {unread > 0 && (
          <button
            type="button"
            onClick={markAll}
            disabled={pending}
            className="ml-auto inline-flex items-center gap-1 rounded-lg border border-os-line bg-os-raised px-2.5 py-1 text-[11px] font-semibold text-os-secondary transition hover:text-os-text disabled:opacity-50"
          >
            {pending ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCheck className="h-3 w-3" />}
            Mark all read
          </button>
        )}
      </div>

      {local.length === 0 ? (
        <p className="px-4 py-10 text-center text-[12px] text-os-muted">
          No notifications yet. Diet approvals and new messages will appear here.
        </p>
      ) : (
        <ul className="divide-y divide-os-line">
          {local.map((r) => (
            <li key={r.id} className={cn("px-4 py-3", !r.read && "bg-os-accent/[0.06]")}>
              <div className="flex items-start gap-3">
                <span
                  className={cn(
                    "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full",
                    r.read ? "bg-transparent" : "bg-os-accent"
                  )}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-os-text">{r.title}</p>
                  {r.body && <p className="mt-0.5 text-[11.5px] text-os-muted">{r.body}</p>}
                  <p className="mt-1 text-[9.5px] uppercase tracking-wider text-os-muted">{when(r.createdAt)}</p>
                </div>
                {!r.read && (
                  <button
                    type="button"
                    onClick={() => markOne(r.id)}
                    className="shrink-0 text-[10px] font-semibold text-os-accent"
                  >
                    Mark read
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

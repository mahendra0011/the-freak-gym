"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Loader2, UserPlus, X } from "lucide-react";
import { approveJoinAction, rejectJoinAction } from "@/app/actions/members";
import type { JoinRequestRow } from "@/lib/os/members";
import { formatDateIST } from "@/lib/os/format";

export default function JoinRequestsBoard({ requests }: { requests: JoinRequestRow[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());

  const visible = requests.filter((r) => !hidden.has(r.memberId));

  const act = (id: string, approve: boolean) => {
    setError(null);
    setBusyId(id);
    startTransition(async () => {
      const res = approve ? await approveJoinAction(id) : await rejectJoinAction(id);
      setBusyId(null);
      if (res.ok) {
        setHidden((prev) => new Set(prev).add(id));
        router.refresh();
      } else setError(res.error ?? "Action failed. Please try again.");
    });
  };

  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 text-[14px] font-semibold text-os-text">
        <UserPlus className="h-4 w-4 text-os-accent" />
        New member joins
        {visible.length > 0 && (
          <span className="rounded-full bg-os-accent/20 px-2 py-0.5 text-[10px] font-bold text-os-accent">
            {visible.length} pending
          </span>
        )}
      </h2>

      {error && (
        <p className="rounded-xl border border-os-danger/30 bg-os-danger/10 px-3 py-2 text-xs text-os-danger">
          {error}
        </p>
      )}

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-os-line p-6 text-center">
          <p className="text-[12.5px] text-os-muted">No pending join requests. New gym-code signups will appear here.</p>
        </div>
      ) : (
        visible.map((r) => {
          const busy = busyId === r.memberId && pending;
          return (
            <div
              key={r.memberId}
              className="flex flex-col justify-between gap-3 rounded-2xl border border-os-line bg-os-surface p-4 sm:flex-row sm:items-center"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-os-text">
                  {r.name}{" "}
                  <span className="font-mono text-[10px] text-os-muted">{r.memberCode}</span>
                </p>
                <p className="mt-0.5 truncate text-[11.5px] text-os-muted">
                  {r.phone ? `+91 ${r.phone}` : "No phone"}
                  {r.email ? ` · ${r.email}` : ""} · Joined {formatDateIST(r.joinedOn)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => act(r.memberId, true)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-os-success px-3 text-[11px] font-semibold text-[#031018] disabled:opacity-50"
                >
                  {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                  Approve
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => act(r.memberId, false)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-os-danger/40 px-3 text-[11px] font-semibold text-os-danger disabled:opacity-50"
                >
                  <X className="h-3 w-3" /> Reject
                </button>
              </div>
            </div>
          );
        })
      )}
    </section>
  );
}

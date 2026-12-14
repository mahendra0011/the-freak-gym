"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RotateCcw, Trash2 } from "lucide-react";
import { restoreMemberAction } from "@/app/actions/members";
import type { DeletedMemberRow } from "@/lib/os/members";

export default function TrashPanel({ deleted }: { deleted: DeletedMemberRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const restore = (id: string) => {
    setError(null);
    setBusy(id);
    startTransition(async () => {
      const res = await restoreMemberAction(id);
      setBusy(null);
      if (res.ok) router.refresh();
      else setError(res.error ?? "Restore failed");
    });
  };

  if (deleted.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-os-line px-4 py-6 text-center">
        <p className="flex items-center justify-center gap-2 text-[12px] text-os-muted">
          <Trash2 className="h-4 w-4" /> Trash khali hai — deleted members yahan restore ho sakte hain.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-os-line bg-os-surface p-4">
      <div className="flex items-center gap-2">
        <Trash2 className="h-4 w-4 text-os-danger" />
        <h2 className="text-sm font-semibold text-os-text">Trash</h2>
        <span className="rounded-full bg-os-danger/15 px-2 py-0.5 text-[10px] font-semibold text-os-danger">
          {deleted.length} deleted
        </span>
      </div>
      {error && <p className="mt-2 text-[11px] text-os-danger">{error}</p>}
      <ul className="mt-3 divide-y divide-os-line/70">
        {deleted.map((m) => (
          <li key={m.id} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-[12.5px] font-medium text-os-text">
                {m.name} <span className="font-mono text-[10px] text-os-muted">{m.memberCode}</span>
              </p>
              <p className="text-[10.5px] text-os-muted">
                Deleted {m.deletedAt.slice(0, 10)} · status {m.status}
              </p>
            </div>
            <button
              type="button"
              onClick={() => restore(m.id)}
              disabled={pending && busy === m.id}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-os-line bg-os-raised px-3 py-1.5 text-[11px] font-semibold text-os-text transition hover:border-os-accent/50 disabled:opacity-50"
            >
              {pending && busy === m.id ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <RotateCcw className="h-3 w-3" />
              )}
              Restore
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

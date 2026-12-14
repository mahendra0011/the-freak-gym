"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { deleteMemberAction } from "@/app/actions/members";

export default function DeleteMemberButton({ memberId, memberName }: { memberId: string; memberName: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const del = () => {
    setError(null);
    startTransition(async () => {
      const res = await deleteMemberAction(memberId);
      if (res.ok) router.push("/owner/members");
      else setError(res.error ?? "Delete failed");
    });
  };

  if (!confirm) {
    return (
      <button
        type="button"
        onClick={() => setConfirm(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-os-danger/40 px-3 py-2 text-[11px] font-semibold text-os-danger transition hover:bg-os-danger/10"
      >
        <Trash2 className="h-3.5 w-3.5" /> Delete member
      </button>
    );
  }

  return (
    <span className="inline-flex items-center gap-2">
      <span className="text-[11px] text-os-muted">
        {memberName} ko trash me bhejein? Restore baad me ho sakta hai.
      </span>
      <button
        type="button"
        onClick={del}
        disabled={pending}
        className="inline-flex items-center gap-1 rounded-lg bg-os-danger px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50"
      >
        {pending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
        Confirm delete
      </button>
      <button
        type="button"
        onClick={() => setConfirm(false)}
        className="rounded-lg border border-os-line px-2.5 py-1.5 text-[11px] font-semibold text-os-secondary"
      >
        Cancel
      </button>
      {error && <span className="text-[11px] text-os-danger">{error}</span>}
    </span>
  );
}

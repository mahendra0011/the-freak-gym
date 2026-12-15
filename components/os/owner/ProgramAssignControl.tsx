"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SIGNATURE_PROGRAMS } from "@/lib/os/workout";
import { setMemberProgramAction } from "@/app/actions/coaching";

/** Owner assigns a signature program to a member (drives their daily workout). */
export default function ProgramAssignControl({
  memberId,
  activeProgramId,
}: {
  memberId: string;
  activeProgramId: string | null;
}) {
  const router = useRouter();
  const [value, setValue] = useState(activeProgramId ?? "");
  const [pending, startTransition] = useTransition();
  const dirty = value !== (activeProgramId ?? "");

  return (
    <div className="flex items-center justify-end gap-2">
      <select
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="h-8 max-w-[190px] rounded-lg border border-os-line bg-os-surface px-2 text-[11px] text-os-text outline-none"
        aria-label="Assigned program"
      >
        <option value="">Goal-based split (auto)</option>
        {SIGNATURE_PROGRAMS.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={pending || !dirty}
        onClick={() =>
          startTransition(async () => {
            const res = await setMemberProgramAction(memberId, value || null);
            if (res.ok) router.refresh();
          })
        }
        className="rounded-lg bg-os-accent px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-os-accent-strong disabled:opacity-40"
      >
        {pending ? "Saving…" : "Assign"}
      </button>
    </div>
  );
}

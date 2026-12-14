"use client";

import { useState, useTransition } from "react";
import { Check, Loader2, Save } from "lucide-react";
import { saveMemberNotesAction } from "@/app/actions/members";

export default function MemberNotesEditor({
  memberId,
  initialNotes,
}: {
  memberId: string;
  initialNotes: string | null;
}) {
  const [notes, setNotes] = useState(initialNotes ?? "");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = () => {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const res = await saveMemberNotesAction({ memberId, notes });
      if (res.ok) setSaved(true);
      else setError(res.error ?? "Save failed");
    });
  };

  return (
    <div className="rounded-xl border border-os-line bg-os-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[11px] font-bold uppercase tracking-wider text-os-muted">
          Owner Notes
        </h2>
        {saved && (
          <span className="inline-flex items-center gap-1 text-[11px] text-os-success">
            <Check className="h-3 w-3" /> Saved
          </span>
        )}
      </div>
      <textarea
        value={notes}
        onChange={(e) => {
          setNotes(e.target.value);
          setSaved(false);
        }}
        rows={4}
        maxLength={4000}
        placeholder="Injury history, preferences, follow-up reminders…"
        className="mt-2 w-full resize-y rounded-lg border border-os-line bg-os-inset px-3 py-2 text-[13px] leading-relaxed text-os-text outline-none placeholder:text-os-muted focus:border-os-accent/50"
      />
      <div className="mt-2 flex items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={pending}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-os-accent px-3 text-[11px] font-semibold text-[#031018] transition hover:bg-os-accent-strong disabled:opacity-50"
        >
          {pending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
          Save notes
        </button>
        {error && <span className="text-[11px] text-os-danger">{error}</span>}
      </div>
    </div>
  );
}

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { updateExerciseCuesAction } from "@/app/actions/exercises";

/** Inline cue editor for one exercise-library row. */
export default function ExerciseCueEditor({
  exerciseId,
  initialInstructions,
  initialVideoUrl,
}: {
  exerciseId: string;
  initialInstructions: string | null;
  initialVideoUrl: string | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [instructions, setInstructions] = useState(initialInstructions ?? "");
  const [videoUrl, setVideoUrl] = useState(initialVideoUrl ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 rounded-md border border-os-line px-2 py-1 text-[10px] font-semibold text-os-secondary transition hover:bg-os-raised hover:text-os-text"
      >
        <Pencil className="h-3 w-3" /> {initialInstructions || initialVideoUrl ? "Edit cue" : "Add cue"}
      </button>
    );
  }

  const save = () => {
    setError(null);
    startTransition(async () => {
      const res = await updateExerciseCuesAction({ exerciseId, instructions, videoUrl });
      if (res.ok) {
        setOpen(false);
        router.refresh();
      } else {
        setError(res.error ?? "Could not save cue");
      }
    });
  };

  return (
    <div className="space-y-2">
      <textarea
        value={instructions}
        onChange={(e) => setInstructions(e.target.value)}
        rows={3}
        placeholder="Coaching cue, e.g. Chest up, knees track out, control the eccentric…"
        className="w-full rounded-lg border border-os-line bg-os-inset px-3 py-2 text-[12px] text-os-text outline-none focus:border-os-accent/50"
      />
      <input
        value={videoUrl}
        onChange={(e) => setVideoUrl(e.target.value)}
        placeholder="Demo video URL (https://…)"
        className="h-9 w-full rounded-lg border border-os-line bg-os-inset px-3 text-[12px] text-os-text outline-none focus:border-os-accent/50"
      />
      {error && <p className="text-[11px] text-[#ff8a8a]">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={save}
          className="rounded-lg bg-os-accent px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-os-accent-strong disabled:opacity-50"
        >
          {pending ? "Saving…" : "Save cue"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="rounded-lg border border-os-line px-3 py-1.5 text-[11px] font-semibold text-os-secondary transition hover:text-os-text"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

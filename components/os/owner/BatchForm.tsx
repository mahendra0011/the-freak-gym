"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createBatchAction } from "@/app/actions/members";
import { Button } from "@/components/ui/button";

export default function BatchForm({
  trainers = [],
}: {
  trainers?: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [timing, setTiming] = useState("");
  const [trainerId, setTrainerId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = () => {
    if (name.trim().length < 2) {
      setError("Enter the batch name");
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await createBatchAction({
        name: name.trim(),
        timing: timing.trim() || undefined,
        trainerId: trainerId || null,
      });
      if (res.ok) {
        setName("");
        setTiming("");
        setTrainerId("");
        router.refresh();
      } else setError(res.error ?? "Batch could not be saved");
    });
  };

  return (
    <div className="rounded-2xl border border-os-line bg-os-surface p-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-os-secondary">Batch name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Morning Strength"
            className="h-9 w-52 rounded-xl border border-os-line bg-os-inset px-3 text-[13px] text-os-text outline-none focus:border-os-accent/50"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-os-secondary">Timing</span>
          <input
            value={timing}
            onChange={(e) => setTiming(e.target.value)}
            placeholder="6:00 AM – 8:00 AM"
            className="h-9 w-52 rounded-xl border border-os-line bg-os-inset px-3 text-[13px] text-os-text outline-none focus:border-os-accent/50"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-os-secondary">Trainer / coach</span>
          <select
            value={trainerId}
            onChange={(e) => setTrainerId(e.target.value)}
            className="h-9 w-52 rounded-xl border border-os-line bg-os-inset px-3 text-[13px] text-os-text outline-none focus:border-os-accent/50"
          >
            <option value="">Unassigned</option>
            {trainers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <Button type="button" onClick={save} disabled={pending}>
          {pending ? "Saving…" : "Add batch"}
        </Button>
      </div>
      {error && <p className="mt-2 text-[11.5px] text-os-danger">{error}</p>}
    </div>
  );
}

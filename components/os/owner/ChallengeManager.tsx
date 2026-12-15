"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2, Trophy } from "lucide-react";
import { createChallengeAction, deleteChallengeAction } from "@/app/actions/challenges";
import type { ChallengeRow } from "@/lib/os/challenges";
import { cn } from "@/lib/utils";

const STATUS_CLS: Record<string, string> = {
  live: "bg-emerald-400/15 text-emerald-300",
  upcoming: "bg-sky-400/15 text-sky-300",
  ended: "bg-os-raised text-os-muted",
};

export default function ChallengeManager({ challenges }: { challenges: ChallengeRow[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [metric, setMetric] = useState<"visits" | "prs">("visits");
  const today = new Date().toISOString().slice(0, 10);
  const [startsOn, setStartsOn] = useState(today);
  const [endsOn, setEndsOn] = useState(today);
  const [busyDelete, setBusyDelete] = useState<string | null>(null);

  const inputCls =
    "h-9 w-full rounded-xl border border-os-line bg-os-inset px-3 text-[12.5px] text-os-text outline-none focus:border-os-accent/50";

  const create = () => {
    setError(null);
    startTransition(async () => {
      const res = await createChallengeAction({ title, description, metric, startsOn, endsOn });
      if (res.ok) {
        setTitle("");
        setDescription("");
        router.refresh();
      } else setError(res.error ?? "Challenge could not be created");
    });
  };

  const remove = (id: string) => {
    setError(null);
    setBusyDelete(id);
    startTransition(async () => {
      const res = await deleteChallengeAction(id);
      setBusyDelete(null);
      if (res.ok) router.refresh();
      else setError(res.error ?? "Delete failed");
    });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-os-line bg-os-surface p-4">
        <h3 className="flex items-center gap-2 text-[13px] font-semibold text-os-text">
          <Trophy className="h-4 w-4 text-os-accent" /> Create a challenge
        </h3>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title — e.g. 30-Day Consistency War" className={inputCls} maxLength={120} />
          <select value={metric} onChange={(e) => setMetric(e.target.value as "visits" | "prs")} className={inputCls} aria-label="Metric">
            <option value="visits">Metric: most visits</option>
            <option value="prs">Metric: most PRs</option>
          </select>
          <label className="block">
            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-os-muted">Starts</span>
            <input type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} className={inputCls} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-os-muted">Ends</span>
            <input type="date" value={endsOn} min={startsOn} onChange={(e) => setEndsOn(e.target.value)} className={inputCls} />
          </label>
          <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Prize / note for members (optional)" className={cn(inputCls, "sm:col-span-2")} maxLength={500} />
        </div>
        <div className="mt-3 flex items-center gap-3">
          <button
            type="button"
            onClick={create}
            disabled={pending || title.trim().length < 3}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-os-accent px-4 text-[12px] font-semibold text-[#031018] transition hover:bg-os-accent-strong disabled:opacity-50"
          >
            {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Create challenge
          </button>
          {error && <span className="text-[11px] text-os-danger">{error}</span>}
        </div>
      </div>

      {challenges.length > 0 && (
        <div className="space-y-2">
          {challenges.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-os-line bg-os-surface p-4">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-[13px] font-semibold text-os-text">
                  {c.title}
                  <span className={cn("rounded-full px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider", STATUS_CLS[c.status])}>
                    {c.status}
                  </span>
                </p>
                <p className="mt-0.5 text-[11px] text-os-muted">
                  {c.startsOn} → {c.endsOn} · {c.metric === "visits" ? "Most visits" : "Most PRs"} · {c.participants} participants
                  {c.leaderName ? ` · Leading: ${c.leaderName} (${c.leaderValue})` : ""}
                </p>
                {c.description && <p className="mt-1 text-[11px] text-os-secondary">{c.description}</p>}
              </div>
              <button
                type="button"
                onClick={() => remove(c.id)}
                disabled={busyDelete === c.id}
                className="inline-flex items-center gap-1 rounded-lg border border-os-danger/40 px-2.5 py-1.5 text-[11px] font-semibold text-os-danger transition hover:bg-os-danger/10 disabled:opacity-50"
              >
                {busyDelete === c.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
                Delete
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

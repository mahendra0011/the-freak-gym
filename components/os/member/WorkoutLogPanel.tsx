"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Dumbbell } from "lucide-react";
import { logSetAction } from "@/app/actions/coaching";
import { Button } from "@/components/ui/button";

export default function WorkoutLogPanel({ exercises }: { exercises: string[] }) {
  const router = useRouter();
  const [exercise, setExercise] = useState(exercises[0] ?? "");
  const [weight, setWeight] = useState("");
  const [reps, setReps] = useState("8");
  const [rpe, setRpe] = useState("7");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = () => {
    const w = Number(weight);
    const r = Number(reps);
    if (!exercise) return setError("Select an exercise");
    if (!Number.isFinite(w) || w < 0) return setError("Enter weight (0 for bodyweight)");
    if (!Number.isFinite(r) || r < 1) return setError("Enter reps");
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const res = await logSetAction({
        exerciseName: exercise,
        weightKg: w,
        reps: r,
        rpe: Number(rpe) || undefined,
      });
      if (res.ok) {
        setMessage(
          `${res.isPr ? "🏆 New PR! " : ""}${res.suggestion ?? "Set logged."}`
        );
        setWeight("");
        router.refresh();
      } else setError(res.error ?? "Set could not be logged");
    });
  };

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
        <label className="block sm:col-span-1">
          <span className="mb-1 block text-[10.5px] font-medium text-os-secondary">Exercise</span>
          <select
            value={exercise}
            onChange={(e) => setExercise(e.target.value)}
            className="h-9 w-full rounded-xl border border-os-line bg-os-inset px-2 text-[12px] text-os-text outline-none"
          >
            {exercises.map((e) => (
              <option key={e} value={e}>{e}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-[10.5px] font-medium text-os-secondary">Weight (kg)</span>
          <input
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
            inputMode="decimal"
            placeholder="40"
            className="h-9 w-full rounded-xl border border-os-line bg-os-inset px-2 text-[12px] text-os-text outline-none"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[10.5px] font-medium text-os-secondary">Reps</span>
          <input
            value={reps}
            onChange={(e) => setReps(e.target.value)}
            inputMode="numeric"
            className="h-9 w-full rounded-xl border border-os-line bg-os-inset px-2 text-[12px] text-os-text outline-none"
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-[10.5px] font-medium text-os-secondary">RPE</span>
          <select
            value={rpe}
            onChange={(e) => setRpe(e.target.value)}
            className="h-9 w-full rounded-xl border border-os-line bg-os-inset px-2 text-[12px] text-os-text outline-none"
          >
            {[6, 7, 8, 9, 10].map((v) => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex items-center gap-2">
        <Button type="button" onClick={save} disabled={pending || !exercise}>
          <Dumbbell className="h-3.5 w-3.5" /> Log set
        </Button>
        {message && <p className="text-[11.5px] text-os-success">{message}</p>}
        {error && <p className="text-[11.5px] text-os-danger">{error}</p>}
      </div>
    </div>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CloudOff, Dumbbell, RefreshCw, Timer, Trophy } from "lucide-react";
import { logSetAction } from "@/app/actions/coaching";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type LastPerfView = { weightKg: number; reps: number; rpe?: number | null; date: string };

type SetType = "normal" | "warmup" | "drop" | "superset";

const SET_TYPES: { id: SetType; label: string; rest: number; hint: string }[] = [
  { id: "normal", label: "Working set", rest: 90, hint: "Standard working set - counts for PRs." },
  { id: "warmup", label: "Warm-up", rest: 45, hint: "Light practice set - never counted as a PR." },
  { id: "drop", label: "Drop set", rest: 90, hint: "Back-off set with less weight after a working set." },
  { id: "superset", label: "Superset", rest: 60, hint: "Paired with another exercise back-to-back." },
];

const REST_SECONDS = 90;

const QUEUE_KEY = "freak-offline-sets-v1";

type QueuedSet = {
  id: string;
  exerciseName: string;
  weightKg: number;
  reps: number;
  rpe?: number;
  setType: SetType;
  queuedAt: number;
};

function readQueue(): QueuedSet[] {
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is QueuedSet =>
        !!item &&
        typeof item === "object" &&
        typeof (item as QueuedSet).exerciseName === "string" &&
        typeof (item as QueuedSet).weightKg === "number" &&
        typeof (item as QueuedSet).reps === "number"
    );
  } catch {
    return [];
  }
}

function writeQueue(queue: QueuedSet[]) {
  try {
    if (queue.length === 0) window.localStorage.removeItem(QUEUE_KEY);
    else window.localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // storage unavailable - nothing else we can do offline
  }
}

export default function WorkoutLogPanel({
  exercises,
  lastPerf = {},
  initialExercise,
}: {
  exercises: string[];
  lastPerf?: Record<string, LastPerfView>;
  initialExercise?: string;
}) {
  const router = useRouter();
  const [exercise, setExercise] = useState(() => {
    const start = initialExercise ?? exercises[0] ?? "";
    return exercises.includes(start) ? start : (exercises[0] ?? "");
  });
  const [weight, setWeight] = useState("");
  const [reps, setReps] = useState("8");
  const [rpe, setRpe] = useState("7");
  const [setType, setSetType] = useState<SetType>("normal");
  const [message, setMessage] = useState<string | null>(null);
  const [isPrCelebration, setIsPrCelebration] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [rest, setRest] = useState<number | null>(null);
  const vibratedRef = useRef(false);

  // Offline queue: sets logged without a connection are stored on this device
  // and synced automatically when the browser comes back online.
  const [queuedCount, setQueuedCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const flushingRef = useRef(false);

  useEffect(() => {
    if (rest == null) return;
    if (rest <= 0) {
      if (!vibratedRef.current) {
        vibratedRef.current = true;
        try {
          navigator.vibrate?.([200, 100, 200]);
        } catch {
          // vibration is best-effort (not supported on desktop)
        }
      }
      return;
    }
    const t = setTimeout(() => setRest((s) => (s == null ? null : s - 1)), 1000);
    return () => clearTimeout(t);
  }, [rest]);

  const flushQueue = useCallback(async () => {
    if (flushingRef.current) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    const queue = readQueue();
    if (queue.length === 0) {
      setQueuedCount(0);
      return;
    }
    flushingRef.current = true;
    setSyncing(true);
    let synced = 0;
    try {
      for (let idx = 0; idx < queue.length; idx++) {
        const item = queue[idx];
        try {
          const res = await logSetAction({
            exerciseName: item.exerciseName,
            weightKg: item.weightKg,
            reps: item.reps,
            rpe: item.rpe,
            setType: item.setType,
          });
          if (!res.ok) break; // server error - keep the rest queued for a later retry
          synced++;
          writeQueue(queue.slice(idx + 1));
        } catch {
          break; // still offline / network error
        }
      }
    } finally {
      flushingRef.current = false;
      setSyncing(false);
      setQueuedCount(readQueue().length);
      if (synced > 0) {
        setMessage(`${synced} offline set${synced === 1 ? "" : "s"} synced.`);
        router.refresh();
      }
    }
  }, [router]);

  useEffect(() => {
    setQueuedCount(readQueue().length);
    const offlineNow = typeof navigator !== "undefined" && navigator.onLine === false;
    setIsOffline(offlineNow);
    if (!offlineNow) void flushQueue();
    const onOnline = () => {
      setIsOffline(false);
      void flushQueue();
    };
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [flushQueue]);

  const prev = lastPerf[exercise.toLowerCase()];
  const activeType = SET_TYPES.find((t) => t.id === setType) ?? SET_TYPES[0];

  const save = () => {
    const w = Number(weight);
    const r = Number(reps);
    if (!exercise) return setError("Select an exercise");
    if (weight.trim() === "" || !Number.isFinite(w) || w < 0) return setError("Enter weight (0 for bodyweight)");
    if (!Number.isFinite(r) || r < 1) return setError("Enter reps");
    setError(null);
    setMessage(null);
    setIsPrCelebration(false);
    const payload = {
      exerciseName: exercise,
      weightKg: w,
      reps: r,
      rpe: Number(rpe) || undefined,
      setType,
    };

    const queueOffline = () => {
      const queue = readQueue();
      queue.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        ...payload,
        queuedAt: Date.now(),
      });
      writeQueue(queue);
      setQueuedCount(queue.length);
      setMessage("No connection - set saved on this device. It will sync automatically when you are back online.");
      setWeight("");
    };

    startTransition(async () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        queueOffline();
        return;
      }
      try {
        const res = await logSetAction(payload);
        if (res.ok) {
          setIsPrCelebration(Boolean(res.isPr));
          setMessage(`${res.isPr ? "New PR! " : ""}${res.suggestion ?? "Set logged."}`);
          setWeight("");
          vibratedRef.current = false;
          setRest(activeType.rest);
          router.refresh();
        } else {
          setError(res.error ?? "Set could not be logged");
        }
      } catch {
        queueOffline();
      }
    });
  };

  const mins = rest != null ? Math.max(0, Math.floor(rest / 60)) : 0;
  const secs = rest != null ? Math.max(0, rest % 60) : 0;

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
            placeholder={prev ? String(prev.weightKg) : "40"}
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

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[10.5px] font-medium text-os-secondary">Set type</span>
        {SET_TYPES.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSetType(t.id)}
            aria-pressed={setType === t.id}
            className={cn(
              "rounded-full border px-2.5 py-1 text-[10.5px] font-semibold transition",
              setType === t.id
                ? "border-os-accent/50 bg-os-accent/15 text-os-accent"
                : "border-os-line bg-os-raised text-os-muted hover:text-os-text"
            )}
          >
            {t.label}
          </button>
        ))}
        <span className="text-[10px] text-os-muted">{activeType.hint}</span>
      </div>

      {prev && (
        <p className="text-[10.5px] text-os-muted">
          Last session ({prev.date}):{" "}
          <span className="font-semibold text-os-secondary">{prev.weightKg} kg × {prev.reps}</span>
          {prev.rpe ? ` @ RPE ${prev.rpe}` : ""} — try to beat it or add a rep.
        </p>
      )}

      {(queuedCount > 0 || isOffline) && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-[11px] text-amber-100">
          <CloudOff className="h-3.5 w-3.5 shrink-0" />
          <span>
            {isOffline
              ? "You are offline. Sets are saved on this device."
              : `${queuedCount} set${queuedCount === 1 ? "" : "s"} waiting to sync.`}
          </span>
          {queuedCount > 0 && !isOffline && (
            <button
              type="button"
              onClick={() => void flushQueue()}
              disabled={syncing}
              className="ml-auto inline-flex items-center gap-1 rounded-lg border border-amber-300/40 px-2 py-0.5 font-semibold text-amber-100 disabled:opacity-50"
            >
              <RefreshCw className={cn("h-3 w-3", syncing && "animate-spin")} />
              {syncing ? "Syncing..." : "Sync now"}
            </button>
          )}
        </div>
      )}

      <div className="flex items-center gap-2">
        <Button type="button" onClick={save} disabled={pending || !exercise}>
          <Dumbbell className="h-3.5 w-3.5" /> Log set
        </Button>
        {message && (
          <p
            className={
              isPrCelebration
                ? "inline-flex items-center gap-1 text-[11.5px] font-semibold text-yellow-300"
                : "text-[11.5px] text-os-success"
            }
          >
            {isPrCelebration && <Trophy className="h-3.5 w-3.5" />}
            {message}
          </p>
        )}
        {error && <p className="text-[11.5px] text-os-danger">{error}</p>}
      </div>

      {rest != null && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-os-accent/30 bg-os-accent/5 px-3 py-2">
          <div className="flex items-center gap-2 text-[12px]">
            <Timer className={rest > 0 ? "h-4 w-4 animate-pulse text-os-accent" : "h-4 w-4 text-os-success"} />
            {rest > 0 ? (
              <span className="text-os-secondary">
                Rest timer:{" "}
                <span className="font-mono text-[14px] font-semibold tabular-nums text-os-text">
                  {mins}:{String(secs).padStart(2, "0")}
                </span>
              </span>
            ) : (
              <span className="font-semibold text-os-success">Rest complete — next set ready</span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {rest > 0 && (
              <button
                type="button"
                onClick={() => setRest((s) => (s == null ? s : s + 30))}
                className="rounded-lg border border-os-line bg-os-raised px-2 py-1 text-[10.5px] font-semibold text-os-secondary"
              >
                +30s
              </button>
            )}
            <button
              type="button"
              onClick={() => setRest(null)}
              className="rounded-lg border border-os-line bg-os-raised px-2 py-1 text-[10.5px] font-semibold text-os-secondary"
            >
              {rest > 0 ? "Skip" : "Dismiss"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

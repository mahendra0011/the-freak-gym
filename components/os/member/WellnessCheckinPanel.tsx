"use client";

import { useState, useTransition } from "react";
import { Activity, Award, Check, Flame, Loader2, Moon, Sparkles, Zap } from "lucide-react";
import { saveWellnessCheckinAction } from "@/app/actions/wellness";
import { cn } from "@/lib/utils";

type Log = {
  date: string;
  sleepHours: number | null;
  sleepQuality: number | null;
  stress: number | null;
  mood: number | null;
  cravings: number | null;
  soreness: number | null;
  hrvMs: number | null;
  plankSec: number | null;
  notes: string | null;
} | null;

type Recovery = {
  score: number;
  band: "green" | "amber" | "red";
  label: string;
  trainingAdvice: "heavy" | "moderate" | "light" | "rest";
  headline: string;
  suggestion: string;
  factors: { label: string; impact: number }[];
};

type Gamification = {
  xp: number;
  xpBreakdown: { label: string; xp: number }[];
  streakDays: number;
  level: { name: string; min: number; next: { name: string; min: number } | null; pct: number };
  badges: { id: string; label: string; hint: string; earned: boolean }[];
  earnedBadges: number;
};

const BAND: Record<string, string> = {
  green: "border-os-success/40 bg-os-success/10 text-os-success",
  amber: "border-os-warning/40 bg-os-warning/10 text-os-warning",
  red: "border-os-danger/40 bg-os-danger/10 text-os-danger",
};

const BAND_BAR: Record<string, string> = {
  green: "bg-os-success",
  amber: "bg-os-warning",
  red: "bg-os-danger",
};

function Scale({
  label,
  value,
  onChange,
  low,
  high,
  hint,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  low: string;
  high: string;
  hint?: string;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-wider text-os-muted">{label}</span>
        <span className="text-[11px] font-semibold tabular-nums text-os-text">{value != null ? `${value}/5` : "Not set"}</span>
      </div>
      <div className="grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(value === n ? null : n)}
            className={cn(
              "h-8 rounded-lg border text-[12px] font-semibold transition",
              value === n
                ? "border-os-accent bg-os-accent text-[#031018]"
                : "border-os-line bg-os-raised text-os-secondary hover:border-os-accent/40"
            )}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="mt-0.5 flex justify-between text-[9.5px] text-os-muted">
        <span>{low}</span>
        <span>{hint}</span>
        <span>{high}</span>
      </div>
    </div>
  );
}

export default function WellnessCheckinPanel({
  today,
  log,
  recovery,
  insights,
  gamification,
  wearableSleep,
  hardSets48h,
}: {
  today: string;
  log: Log;
  recovery: Recovery;
  insights: { id: string; text: string; tone: "positive" | "warning" | "neutral" }[];
  gamification: Gamification;
  wearableSleep: number | null;
  hardSets48h: number;
}) {
  const [sleepHours, setSleepHours] = useState<string>(log?.sleepHours != null ? String(log.sleepHours) : wearableSleep != null ? String(wearableSleep) : "");
  const [sleepQuality, setSleepQuality] = useState<number | null>(log?.sleepQuality ?? null);
  const [stress, setStress] = useState<number | null>(log?.stress ?? null);
  const [mood, setMood] = useState<number | null>(log?.mood ?? null);
  const [cravings, setCravings] = useState<number | null>(log?.cravings ?? null);
  const [soreness, setSoreness] = useState<number | null>(log?.soreness ?? null);
  const [hrv, setHrv] = useState<string>(log?.hrvMs != null ? String(log.hrvMs) : "");
  const [plank, setPlank] = useState<string>(log?.plankSec != null ? String(log.plankSec) : "");
  const [notes, setNotes] = useState<string>(log?.notes ?? "");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const numOrNull = (s: string) => {
    const clean = s.trim().replace(",", ".");
    if (clean === "") return null;
    const n = Number(clean);
    return Number.isFinite(n) ? n : null;
  };

  const save = () => {
    setError(null);
    setSaved(false);
    const payload = {
      date: today,
      sleepHours: numOrNull(sleepHours),
      sleepQuality,
      stress,
      mood,
      cravings,
      soreness,
      hrvMs: numOrNull(hrv),
      plankSec: numOrNull(plank),
      notes: notes.trim() || undefined,
    };
    if (Object.values(payload).every((v) => v == null || v === "" || v === today)) {
      setError("Fill at least one field before saving");
      return;
    }
    startTransition(async () => {
      const res = await saveWellnessCheckinAction(payload);
      if (res.ok) setSaved(true);
      else setError(res.error ?? "Could not save check-in");
    });
  };

  const inputCls =
    "h-9 w-full rounded-xl border border-os-line bg-os-inset px-3 text-[13px] text-os-text outline-none focus:border-os-accent/50";

  return (
    <div className="space-y-4">
      {/* Recovery score */}
      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className={cn("flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl border", BAND[recovery.band])}>
            <span className="text-[24px] font-bold tabular-nums leading-none">{recovery.score}</span>
            <span className="text-[8.5px] font-bold uppercase tracking-wider">/100</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-os-accent" />
              <h2 className="text-[13px] font-semibold text-os-text">Recovery score - {recovery.label}</h2>
            </div>
            <p className="mt-0.5 text-[12px] font-semibold text-os-text">{recovery.headline}</p>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-os-muted">{recovery.suggestion}</p>
          </div>
        </div>
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-os-inset">
          <div className={cn("h-full rounded-full", BAND_BAR[recovery.band])} style={{ width: `${recovery.score}%` }} />
        </div>
        {recovery.factors.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {recovery.factors.map((f) => (
              <span
                key={f.label}
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[10px] font-medium tabular-nums",
                  f.impact > 0
                    ? "border-os-success/30 bg-os-success/10 text-os-success"
                    : f.impact < 0
                      ? "border-os-danger/30 bg-os-danger/10 text-os-danger"
                      : "border-os-line bg-os-raised text-os-muted"
                )}
              >
                {f.label} {f.impact > 0 ? `+${f.impact}` : f.impact}
              </span>
            ))}
          </div>
        )}
        <p className="mt-2 text-[10.5px] text-os-muted">
          {hardSets48h} hard sets logged in the last 48 h.
          {!log && wearableSleep != null ? ` Sleep ${wearableSleep} h taken from your synced wearable.` : ""}
          {!log ? " Check in below to sharpen today's score." : " Score updates as soon as you save today's check-in."}
        </p>
      </section>

      {/* Daily check-in */}
      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <div className="flex items-center gap-2">
          <Moon className="h-4 w-4 text-os-accent" />
          <h2 className="text-[13px] font-semibold text-os-text">Daily check-in</h2>
          <span className="ml-auto text-[10.5px] text-os-muted">{today}</span>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-os-muted">Sleep hours</span>
            <input inputMode="decimal" value={sleepHours} onChange={(e) => setSleepHours(e.target.value)} placeholder="7.5" className={inputCls} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-os-muted">HRV (ms, optional)</span>
            <input inputMode="numeric" value={hrv} onChange={(e) => setHrv(e.target.value)} placeholder="55" className={inputCls} />
          </label>
          <label className="block">
            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-os-muted">Plank hold (sec)</span>
            <input inputMode="numeric" value={plank} onChange={(e) => setPlank(e.target.value)} placeholder="60" className={inputCls} />
          </label>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Scale label="Sleep quality" value={sleepQuality} onChange={setSleepQuality} low="Poor" high="Great" />
          <Scale label="Stress" value={stress} onChange={setStress} low="Calm" high="Very stressed" />
          <Scale label="Mood" value={mood} onChange={setMood} low="Low" high="Great" />
          <Scale label="Cravings" value={cravings} onChange={setCravings} low="None" high="Very strong" hint="1 = none, 5 = intense" />
          <Scale label="Muscle soreness" value={soreness} onChange={setSoreness} low="Fresh" high="Very sore" />
          <label className="block">
            <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-os-muted">Note (optional)</span>
            <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="Slept late, legs sore from squats" className={inputCls} />
          </label>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <button
            type="button"
            onClick={save}
            disabled={pending}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-os-accent px-4 text-[12px] font-semibold text-[#031018] transition hover:bg-os-accent-strong disabled:opacity-50"
          >
            {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            {log ? "Update today's check-in" : "Save today's check-in"}
          </button>
          {saved && <span className="text-[11px] text-os-success">Saved. Recovery score refreshed.</span>}
          {error && <span className="text-[11px] text-os-danger">{error}</span>}
        </div>
        <p className="mt-2 text-[10.5px] text-os-muted">
          Your plank seconds also count toward the monthly Plank-off challenge. Logged plank today: {log?.plankSec ?? 0} sec.
        </p>
      </section>

      {/* Mood insights */}
      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-os-accent" />
          <h2 className="text-[13px] font-semibold text-os-text">Your patterns (last 30 days)</h2>
        </div>
        {insights.length === 0 ? (
          <p className="mt-2 text-[11.5px] text-os-muted">Keep checking in daily. Patterns between sleep, stress, mood and cravings will appear here.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {insights.map((i) => (
              <li
                key={i.id}
                className={cn(
                  "rounded-xl border px-3 py-2 text-[11.5px] leading-relaxed",
                  i.tone === "warning"
                    ? "border-os-warning/30 bg-os-warning/10 text-os-secondary"
                    : i.tone === "positive"
                      ? "border-os-success/30 bg-os-success/10 text-os-secondary"
                      : "border-os-line bg-os-raised text-os-muted"
                )}
              >
                {i.text}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* XP / level / badges */}
      <section className="rounded-2xl border border-os-line bg-os-surface p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Zap className="h-4 w-4 text-os-accent" />
          <h2 className="text-[13px] font-semibold text-os-text">Level {gamification.level.name}</h2>
          <span className="rounded-full border border-os-accent/30 bg-os-accent/10 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-os-accent">
            {gamification.xp} XP
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-os-warning/30 bg-os-warning/10 px-2 py-0.5 text-[10px] font-semibold text-os-warning">
            <Flame className="h-3 w-3" /> {gamification.streakDays}-day streak
          </span>
          <span className="ml-auto inline-flex items-center gap-1 text-[10.5px] text-os-muted">
            <Award className="h-3.5 w-3.5" /> {gamification.earnedBadges}/{gamification.badges.length} badges
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-os-inset">
          <div className="h-full rounded-full bg-os-accent" style={{ width: `${gamification.level.pct}%` }} />
        </div>
        <p className="mt-1 text-[10.5px] text-os-muted">
          {gamification.level.next
            ? `${gamification.level.next.min - gamification.xp} XP to ${gamification.level.next.name}`
            : "Top level reached. Legend status."}
        </p>

        <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {gamification.badges.map((b) => (
            <div
              key={b.id}
              title={b.hint}
              className={cn(
                "rounded-xl border px-2 py-1.5",
                b.earned ? "border-os-accent/40 bg-os-accent/10" : "border-os-line bg-os-raised/50 opacity-60"
              )}
            >
              <p className={cn("text-[11px] font-semibold", b.earned ? "text-os-text" : "text-os-muted")}>{b.label}</p>
              <p className="truncate text-[9.5px] text-os-muted">{b.hint}</p>
            </div>
          ))}
        </div>

        <details className="mt-3 rounded-xl border border-os-line bg-os-raised px-3 py-2">
          <summary className="cursor-pointer text-[11.5px] font-semibold text-os-accent">How XP adds up</summary>
          <ul className="mt-2 space-y-1">
            {gamification.xpBreakdown.map((x) => (
              <li key={x.label} className="flex items-center justify-between text-[11px] text-os-secondary">
                <span>{x.label}</span>
                <span className="tabular-nums text-os-muted">+{x.xp}</span>
              </li>
            ))}
          </ul>
        </details>
      </section>
    </div>
  );
}

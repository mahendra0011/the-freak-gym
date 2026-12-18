"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Mic, MicOff, Play, SkipForward, Square, Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";

type ExerciseCue = { name: string; sets: number; reps: string; restSec: number };

type FlatCue = { exercise: string; setNo: number; totalSets: number; reps: string; restSec: number };

function speak(text: string, lang: string, enabled: boolean) {
  if (!enabled || typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === "hi" ? "hi-IN" : "en-IN";
    u.rate = 0.98;
    u.pitch = 1;
    window.speechSynthesis.speak(u);
  } catch {
    // speech unavailable - silent
  }
}

function beep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
    setTimeout(() => void ctx.close().catch(() => undefined), 500);
  } catch {
    // ignore
  }
}

/**
 * Hands-free voice workout coach. Speaks every set, runs rest timers between
 * sets and listens for simple voice commands (next, repeat, rest, stop) in
 * English or Hindi. Uses the browser Speech Synthesis + Speech Recognition
 * APIs; nothing is sent to a server.
 */
export default function VoiceCoach({ exercises, lang = "en" }: { exercises: ExerciseCue[]; lang?: "en" | "hi" }) {
  const cues = useMemo<FlatCue[]>(() => {
    const out: FlatCue[] = [];
    for (const ex of exercises) {
      const sets = Math.max(1, Math.min(10, Math.round(ex.sets || 3)));
      for (let s = 1; s <= sets; s++) {
        out.push({ exercise: ex.name, setNo: s, totalSets: sets, reps: ex.reps || "8-12", restSec: Math.max(15, Math.min(300, ex.restSec || 90)) });
      }
    }
    return out;
  }, [exercises]);

  const [idx, setIdx] = useState(0);
  const [active, setActive] = useState(false);
  const [muted, setMuted] = useState(false);
  const [restLeft, setRestLeft] = useState<number | null>(null);
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(true);
  const idxRef = useRef(0);
  const activeRef = useRef(false);
  const mutedRef = useRef(false);
  const restRef = useRef<number | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    idxRef.current = idx;
  }, [idx]);
  useEffect(() => {
    activeRef.current = active;
  }, [active]);
  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const hasSpeech = "speechSynthesis" in window;
    const hasRec = "SpeechRecognition" in window || "webkitSpeechRecognition" in window;
    setSupported(hasSpeech || hasRec);
    return () => {
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // ignore
      }
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
  }, []);

  // Rest timer tick.
  useEffect(() => {
    if (restLeft == null) return;
    if (restLeft <= 0) {
      setRestLeft(null);
      restRef.current = null;
      beep();
      // Rest finished: move to the next set (same as Skip rest / Next), so
      // "Set done" never restarts the timer for the set just completed.
      if (activeRef.current) advance("Rest over.");
      return;
    }
    const t = setTimeout(() => setRestLeft((v) => (v == null ? null : v - 1)), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restLeft]);

  function cueText(c: FlatCue, prefix = ""): string {
    if (lang === "hi") {
      return `${prefix} ${c.exercise}, सेट ${c.setNo} कुल ${c.totalSets} में से, ${c.reps} रेप्स।`.trim();
    }
    return `${prefix} ${c.exercise}, set ${c.setNo} of ${c.totalSets}, ${c.reps} reps.`.trim();
  }

  function announce(c: FlatCue, prefix = "") {
    speak(cueText(c, prefix), lang, !mutedRef.current);
  }

  const start = () => {
    if (cues.length === 0) return;
    setActive(true);
    setRestLeft(null);
    // Resume mid-workout; after the last cue, start the workout over.
    const atEnd = idxRef.current >= cues.length - 1;
    const startIdx = atEnd ? 0 : idxRef.current;
    setIdx(startIdx);
    idxRef.current = startIdx;
    announce(cues[startIdx], lang === "hi" ? "वॉइस कोच शुरू।" : "Voice coach on.");
  };

  const stop = () => {
    setActive(false);
    setRestLeft(null);
    restRef.current = null;
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // ignore
    }
  };

  const repeat = () => {
    const c = cues[idxRef.current];
    if (c) announce(c);
  };

  /** Move to the next set and announce it; ends the workout after the last cue. */
  const advance = (prefix: string) => {
    if (idxRef.current >= cues.length - 1) {
      stop();
      speak(lang === "hi" ? "वर्कआउट पूरा। बहुत बढ़िया।" : "Workout complete. Great work.", lang, !mutedRef.current);
      return;
    }
    const n = idxRef.current + 1;
    setIdx(n);
    idxRef.current = n;
    setRestLeft(null);
    announce(cues[n], prefix);
  };

  const next = () => {
    advance(lang === "hi" ? "अगला।" : "Next.");
  };

  const completeSet = () => {
    const c = cues[idxRef.current];
    if (!c) return;
    if (idxRef.current >= cues.length - 1) {
      next();
      return;
    }
    setRestLeft(c.restSec);
    restRef.current = c.restSec;
    speak(lang === "hi" ? `सेट पूरा। ${c.restSec} सेकंड आराम।` : `Set done. Rest ${c.restSec} seconds.`, lang, !mutedRef.current);
  };

  const skipRest = () => {
    setRestLeft(null);
    restRef.current = null;
    next();
  };

  const toggleMic = () => {
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }
    type RecCtor = new () => {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onend: (() => void) | null;
      onerror: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.lang = lang === "hi" ? "hi-IN" : "en-IN";
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (e) => {
        const last = e.results[e.results.length - 1];
        const text = String(last?.[0]?.transcript ?? "").toLowerCase();
        if (/(next|aage|अगला|skip)/.test(text)) {
          if (restRef.current != null) skipRest();
          else next();
        } else if (/(repeat|dohra|दोहरा|again)/.test(text)) {
          repeat();
        } else if (/(rest|daw|दम|break|pause|रुको|ruko)/.test(text)) {
          const c = cues[idxRef.current];
          if (c) {
            setRestLeft(c.restSec);
            restRef.current = c.restSec;
          }
        } else if (/(stop|band|बंद|रोको|roko)/.test(text)) {
          stop();
        }
      };
      rec.onend = () => setListening(false);
      rec.onerror = () => setListening(false);
      rec.start();
      recognitionRef.current = rec;
      setListening(true);
    } catch {
      setListening(false);
    }
  };

  if (exercises.length === 0) return null;

  const current = cues[Math.min(idx, Math.max(0, cues.length - 1))];
  const progressPct = cues.length ? Math.round(((idx + 1) / cues.length) * 100) : 0;

  return (
    <section className="rounded-2xl border border-os-line bg-os-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Volume2 className="h-4 w-4 text-os-accent" />
        <h2 className="text-[13px] font-semibold text-os-text">Voice workout coach</h2>
        <span className="rounded-full border border-os-line bg-os-raised px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-os-muted">
          {lang === "hi" ? "हिंदी आवाज़" : "English voice"}
        </span>
        <button
          type="button"
          onClick={() => {
            setMuted((m) => !m);
            if (!muted) {
              try {
                window.speechSynthesis?.cancel();
              } catch {
                // ignore
              }
            }
          }}
          className="ml-auto rounded-lg border border-os-line p-1.5 text-os-muted hover:text-os-text"
          aria-label={muted ? "Unmute voice coach" : "Mute voice coach"}
        >
          {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
        </button>
      </div>
      <p className="mt-1 text-[11.5px] leading-relaxed text-os-muted">
        Hands-free cues for today&apos;s plan with rest timers. Tap start, then press &quot;Set done&quot; after each set. Voice commands:
        next, repeat, rest, stop.
      </p>

      {!supported && (
        <p className="mt-2 text-[11px] text-os-warning">
          Your browser does not support speech. You can still use the on-screen cue and rest timer.
        </p>
      )}

      {current && (
        <div className="mt-3 rounded-xl border border-os-accent/30 bg-os-accent/5 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[13px] font-semibold text-os-text">{current.exercise}</p>
            <span className="text-[10.5px] tabular-nums text-os-muted">
              Cue {idx + 1} of {cues.length}
            </span>
          </div>
          <p className="mt-0.5 text-[11.5px] text-os-secondary">
            Set {current.setNo} of {current.totalSets} - {current.reps} reps - rest {current.restSec}s
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-os-inset">
            <div className="h-full rounded-full bg-os-accent transition-all" style={{ width: `${progressPct}%` }} />
          </div>
          {restLeft != null && (
            <div className="mt-2 flex items-center justify-between rounded-lg border border-os-warning/30 bg-os-warning/10 px-3 py-2">
              <span className="text-[12px] font-semibold tabular-nums text-os-warning">Rest: {restLeft}s</span>
              <button type="button" onClick={skipRest} className="text-[11px] font-semibold text-os-accent hover:underline">
                Skip rest
              </button>
            </div>
          )}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {!active ? (
          <button
            type="button"
            onClick={start}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-os-accent px-4 text-[12px] font-semibold text-[#031018] hover:bg-os-accent-strong"
          >
            <Play className="h-3.5 w-3.5" /> Start voice coach
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={completeSet}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-os-accent px-4 text-[12px] font-semibold text-[#031018] hover:bg-os-accent-strong"
            >
              <Play className="h-3.5 w-3.5" /> Set done
            </button>
            <button
              type="button"
              onClick={next}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-os-line bg-os-raised px-3 text-[12px] font-semibold text-os-secondary hover:border-os-accent/40"
            >
              <SkipForward className="h-3.5 w-3.5" /> Next
            </button>
            <button
              type="button"
              onClick={repeat}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-os-line bg-os-raised px-3 text-[12px] font-semibold text-os-secondary hover:border-os-accent/40"
            >
              <Volume2 className="h-3.5 w-3.5" /> Repeat cue
            </button>
            <button
              type="button"
              onClick={toggleMic}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[12px] font-semibold",
                listening ? "border-os-success/50 bg-os-success/10 text-os-success" : "border-os-line bg-os-raised text-os-secondary hover:border-os-accent/40"
              )}
            >
              {listening ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
              {listening ? "Listening..." : "Voice commands"}
            </button>
            <button
              type="button"
              onClick={stop}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-os-danger/40 px-3 text-[12px] font-semibold text-os-danger"
            >
              <Square className="h-3.5 w-3.5" /> Stop
            </button>
          </>
        )}
      </div>
    </section>
  );
}

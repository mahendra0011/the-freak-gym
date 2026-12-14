"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

type Turn = { role: "user" | "assistant"; text: string };

const SUGGESTIONS = [
  "Aaj ka collection aur profit ka summary do",
  "Kaunse members churn risk pe hain aur kya karna chahiye?",
  "Is mahine ki lead conversion kaise improve karun?",
  "Dues recovery ke liye 3-step plan batao",
];

export default function CopilotChat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ask = async (text: string) => {
    const clean = text.trim();
    if (!clean || busy) return;
    setError(null);
    setPrompt("");
    setTurns((t) => [...t, { role: "user", text: clean }]);
    setBusy(true);
    try {
      const res = await fetch("/api/v1/ai/copilot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: clean }),
      });
      const json = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok) {
        setError(json.error ?? "Copilot failed");
      } else {
        setTurns((t) => [...t, { role: "assistant", text: json.reply ?? "" }]);
      }
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-os-line bg-os-surface p-4">
        <div className="flex items-start gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-os-accent-soft text-os-accent">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <p className="text-[13px] font-semibold text-os-text">Ask about your gym</p>
            <p className="mt-0.5 text-[11.5px] text-os-muted">
              Live collection, dues, retention aur churn data ke saath jawab milta hai.
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => ask(s)}
              disabled={busy}
              className="rounded-full border border-os-line bg-os-raised px-3 py-1 text-[10.5px] font-medium text-os-secondary transition hover:border-os-accent/40 hover:text-os-text disabled:opacity-50"
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        {turns.length === 0 && (
          <div className="rounded-2xl border border-os-line bg-os-surface px-5 py-8 text-center text-[12px] text-os-muted">
            Koi bhi suggestion tap karo, ya apna sawaal type karo.
          </div>
        )}
        {turns.map((t, i) => (
          <div
            key={`${t.role}-${i}`}
            className={
              t.role === "user"
                ? "ml-auto max-w-[85%] rounded-2xl rounded-br-md border border-os-accent/25 bg-os-accent-soft px-4 py-2.5 text-[12.5px] text-os-text"
                : "mr-auto max-w-[92%] whitespace-pre-wrap rounded-2xl rounded-bl-md border border-os-line bg-os-surface px-4 py-3 text-[12.5px] leading-relaxed text-os-secondary"
            }
          >
            {t.text}
          </div>
        ))}
        {busy && <p className="text-[11.5px] text-os-muted">Copilot soch raha hai…</p>}
      </div>

      {error && <p className="text-[11.5px] text-os-danger">{error}</p>}

      <div className="flex gap-2">
        <input
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void ask(prompt);
            }
          }}
          placeholder="Puchho: collection, churn, offers…"
          className="h-10 w-full rounded-xl border border-os-line bg-os-surface px-3 text-[13px] text-os-text outline-none focus:border-os-accent/50"
        />
        <Button type="button" onClick={() => ask(prompt)} disabled={busy || !prompt.trim()}>
          Ask
        </Button>
      </div>
    </div>
  );
}

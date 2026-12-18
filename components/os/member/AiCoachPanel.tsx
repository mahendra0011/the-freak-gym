"use client";

import { useEffect, useRef, useState } from "react";
import { Send, Sparkles, Trash2 } from "lucide-react";

type Msg = { role: "user" | "ai"; kind?: "error"; text: string };

const WELCOME: Msg = {
  role: "ai",
  text: "Hello! I am your FitForge AI Coach powered by Gemini. Ask me for an Indian diet plan, workout split, or calorie advice.",
};

const STORAGE_KEY = "freak-ai-coach-v1";

const QUICK_PROMPTS = [
  "2200 kcal Veg Fat Loss Indian Diet Plan (katori/roti)",
  "4-Day Upper/Lower Muscle Gain Workout Split",
  "100g Protein in ₹100/day Indian Budget Diet",
];

/** Reusable AI coach chat (member AI coach page + unified inbox tab). */
export default function AiCoachPanel() {
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([WELCOME]);
  const hydrated = useRef(false);

  // Restore the conversation from this device so refresh doesn't wipe it.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Msg[];
        if (Array.isArray(parsed) && parsed.length > 0) setMessages(parsed);
      }
    } catch {
      // storage unavailable — start fresh
    }
    hydrated.current = true;
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      // quota/unavailable — conversation still works in-memory
    }
  }, [messages]);

  const clearConversation = () => {
    setMessages([WELCOME]);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || loading) return;
    const history = messages
      .filter((m) => !m.kind)
      .map((m) => ({ role: m.role === "user" ? "user" : "model", text: m.text }))
      .slice(-12);
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setPrompt("");
    setLoading(true);
    try {
      const res = await fetch("/api/v1/ai/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: q, history }),
      });
      const data = (await res.json().catch(() => null)) as { reply?: string; error?: string } | null;
      if (!res.ok || !data?.reply) {
        setMessages((prev) => [
          ...prev,
          {
            role: "ai",
            kind: "error",
            text: data?.error || "AI coach is unavailable right now. Please try again in a moment.",
          },
        ]);
      } else {
        setMessages((prev) => [...prev, { role: "ai", text: data.reply ?? "" }]);
      }
    } catch {
      setMessages((prev) => [...prev, { role: "ai", kind: "error", text: "Network error. Please try again." }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <img
            src="/images/generated/ai-coach-avatar.jpg"
            alt="FitForge AI Coach"
            className="h-11 w-11 rounded-xl border border-os-accent/40 object-cover shadow-lg"
          />
          <div>
            <h1 className="text-2xl font-bold text-os-text">AI Coach &amp; Diet Planner</h1>
            <p className="mt-0.5 text-xs text-os-muted">
              Powered by Gemini · Indian katori/roti portions &amp; safety guardrails
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={clearConversation}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-os-line px-2.5 py-1.5 text-[11px] font-medium text-os-secondary transition hover:text-os-text"
        >
          <Trash2 className="h-3 w-3" /> Clear chat
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => send(q)}
            className="rounded-full border border-os-line bg-os-surface px-3 py-1.5 text-[11px] font-medium text-os-secondary hover:border-os-accent/40 hover:text-os-text"
          >
            {q}
          </button>
        ))}
      </div>

      <div className="max-h-[55vh] space-y-3 overflow-y-auto rounded-2xl border border-os-line bg-os-surface p-4">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`rounded-xl p-3 text-xs leading-relaxed whitespace-pre-wrap ${
              m.role === "user"
                ? "ml-auto max-w-[85%] bg-os-accent text-white"
                : m.kind === "error"
                  ? "mr-auto max-w-[90%] border border-[#ff4d4d]/30 bg-[#ff4d4d]/10 text-[#ff8a8a]"
                  : "mr-auto max-w-[90%] bg-os-inset text-os-text"
            }`}
          >
            {m.role === "ai" && (
              <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold text-os-accent">
                <img
                  src="/images/generated/ai-coach-avatar.jpg"
                  alt="FitForge AI"
                  className="h-4 w-4 rounded-full object-cover"
                />
                <Sparkles className="h-3 w-3" /> FitForge AI
              </div>
            )}
            {m.text}
          </div>
        ))}
        {loading && <div className="text-xs text-os-muted">Thinking...</div>}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(prompt);
        }}
        className="flex gap-2"
      >
        <input
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Ask about Indian diet, calories, or workouts..."
          className="h-10 flex-1 rounded-xl border border-os-line bg-os-surface px-3 text-xs text-os-text outline-none"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-os-accent px-4 text-xs font-semibold text-white disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" /> Send
        </button>
      </form>
    </div>
  );
}

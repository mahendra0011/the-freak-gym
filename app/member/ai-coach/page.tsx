"use client";

import { useState } from "react";
import { Send, Sparkles } from "lucide-react";

const QUICK_PROMPTS = [
  "2200 kcal Veg Fat Loss Indian Diet Plan (katori/roti)",
  "4-Day Upper/Lower Muscle Gain Workout Split",
  "100g Protein in ₹100/day Indian Budget Diet",
];

export default function MemberAiCoachPage() {
  const [prompt, setPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<{ role: "user" | "ai"; text: string }[]>([
    {
      role: "ai",
      text: "Hello! I am your FitForge AI Coach powered by Gemini. Ask me for an Indian diet plan, workout split, or calorie advice.",
    },
  ]);

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || loading) return;
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setPrompt("");
    setLoading(true);
    try {
      const res = await fetch("/api/v1/ai/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: q }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        { role: "ai", text: data.reply || data.error || "No response" },
      ]);
    } catch {
      setMessages((prev) => [...prev, { role: "ai", text: "Network error. Please try again." }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-os-text">AI Coach &amp; Diet Planner</h1>
        <p className="mt-1 text-xs text-os-muted">
          Powered by Gemini · Indian katori/roti portions &amp; safety guardrails
        </p>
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

      <div className="rounded-2xl border border-os-line bg-os-surface p-4 space-y-3 max-h-[55vh] overflow-y-auto">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`rounded-xl p-3 text-xs leading-relaxed whitespace-pre-wrap ${
              m.role === "user"
                ? "ml-auto max-w-[85%] bg-os-accent text-white"
                : "mr-auto max-w-[90%] bg-os-inset text-os-text"
            }`}
          >
            {m.role === "ai" && (
              <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold text-os-accent">
                <img src="/images/logo.jpg" alt="FitForge AI" className="h-4 w-4 rounded-full object-cover" />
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
          send(prompt);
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

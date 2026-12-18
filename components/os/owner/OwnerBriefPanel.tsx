"use client";

import { useState } from "react";
import { Check, Copy, Loader2, Sparkles, UserRound } from "lucide-react";

type Brief = {
  memberId: string;
  name: string;
  signals: string[];
  headline: string;
  action: string;
  priority: number;
};

export default function OwnerBriefPanel() {
  const [briefs, setBriefs] = useState<Brief[] | null>(null);
  const [summary, setSummary] = useState("");
  const [model, setModel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const load = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/ai/owner-brief", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
      const data = (await res.json().catch(() => null)) as { briefs?: Brief[]; summary?: string; model?: string; error?: string } | null;
      if (!res.ok || !data?.briefs) {
        setError(data?.error || "Could not generate member briefs.");
      } else {
        setBriefs(data.briefs);
        setSummary(data.summary ?? "");
        setModel(data.model ?? "");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const copy = async (b: Brief) => {
    const text = `Hi ${b.name.split(" ")[0] || "there"}, this is your gym team. ${b.action}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(b.memberId);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setError("Clipboard is blocked by the browser. Copy the text manually.");
    }
  };

  return (
    <section className="rounded-2xl border border-os-line bg-os-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="h-4 w-4 text-os-accent" />
        <h2 className="text-[13px] font-semibold text-os-text">Today&apos;s member briefs</h2>
        {briefs && (
          <span className="rounded-full border border-os-line bg-os-raised px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-os-muted">
            {model === "rules" ? "rule-based" : "AI polished"}
          </span>
        )}
        <button
          type="button"
          onClick={() => void load()}
          disabled={busy}
          className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg bg-os-accent px-3 text-[11px] font-semibold text-[#031018] hover:bg-os-accent-strong disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
          {briefs ? "Refresh briefs" : "Generate member briefs"}
        </button>
      </div>
      <p className="mt-1 text-[11.5px] text-os-muted">
        Who needs attention today and why: skipped visits, falling attendance, weight plateaus, missing workouts, high churn risk and active
        injuries - each with a ready action.
      </p>

      {error && <p className="mt-2 text-[11px] text-os-danger">{error}</p>}

      {briefs && (
        <div className="mt-3 space-y-2.5">
          {summary && (
            <div className="rounded-xl border border-os-accent/30 bg-os-accent/5 px-3 py-2 text-[12px] leading-relaxed text-os-text">
              {summary}
            </div>
          )}
          {briefs.length === 0 && (
            <div className="rounded-xl border border-os-line bg-os-raised px-3 py-4 text-center text-[11.5px] text-os-muted">
              No members need attention right now.
            </div>
          )}
          {briefs.map((b) => (
            <div key={b.memberId} className="rounded-xl border border-os-line bg-os-raised/40 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <UserRound className="h-3.5 w-3.5 text-os-accent" />
                <p className="text-[12.5px] font-semibold text-os-text">{b.name}</p>
                <span className="rounded-full border border-os-line bg-os-surface px-2 py-0.5 text-[9.5px] font-semibold tabular-nums text-os-muted">
                  priority {b.priority}
                </span>
                <button
                  type="button"
                  onClick={() => void copy(b)}
                  className="ml-auto inline-flex items-center gap-1 rounded-lg border border-os-line px-2 py-1 text-[10.5px] font-semibold text-os-secondary hover:border-os-accent/40 hover:text-os-text"
                >
                  {copied === b.memberId ? <Check className="h-3 w-3 text-os-success" /> : <Copy className="h-3 w-3" />}
                  {copied === b.memberId ? "Copied" : "Copy message"}
                </button>
              </div>
              <p className="mt-1.5 text-[12px] font-medium text-os-text">{b.headline}</p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-os-secondary">{b.action}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {b.signals.map((s) => (
                  <span key={s} className="rounded-full border border-os-warning/30 bg-os-warning/10 px-2 py-0.5 text-[10px] text-os-secondary">
                    {s}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

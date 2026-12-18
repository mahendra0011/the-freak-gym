"use client";

import { useState } from "react";
import { Check, Copy, Eye, EyeOff, KeyRound } from "lucide-react";

/**
 * Shows the member's app login password (set by the member at join time or
 * generated on approval) to staff with `members.view`, with reveal + copy.
 */
export default function MemberLoginPassword({
  password,
  source = "set by member at join",
}: {
  password: string;
  source?: string;
}) {
  const [visible, setVisible] = useState(false);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard?.writeText(password);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#0a8cff]/20 bg-[#0a8cff]/[0.05] px-4 py-3">
      <KeyRound className="h-4 w-4 shrink-0 text-[#0a8cff]" />
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-semibold tracking-wide text-white/35 uppercase">
          App login password
        </p>
        <p className="mt-0.5 font-mono text-[13px] text-white/85">
          {visible ? password : "•".repeat(Math.max(8, Math.min(password.length, 14)))}
        </p>
        <p className="mt-0.5 text-[10px] text-white/30">{source}</p>
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 px-2.5 text-[11px] font-medium text-white/70 transition hover:border-white/25 hover:text-white"
          title={visible ? "Hide password" : "Show password"}
        >
          {visible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {visible ? "Hide" : "Show"}
        </button>
        <button
          type="button"
          onClick={copy}
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 px-2.5 text-[11px] font-medium text-white/70 transition hover:border-white/25 hover:text-white"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** Copies an exercise cue (with video link when present) for pasting into chat. */
export default function CopyCueButton({
  exerciseName,
  instructions,
  videoUrl,
}: {
  exerciseName: string;
  instructions: string | null;
  videoUrl: string | null;
}) {
  const [copied, setCopied] = useState(false);
  if (!instructions && !videoUrl) return null;

  const copy = async () => {
    const text = [
      `${exerciseName} cue: ${instructions ?? ""}`,
      videoUrl ? `Demo: ${videoUrl}` : null,
    ]
      .filter(Boolean)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard unavailable — selection copy still possible manually
    }
  };

  return (
    <button
      type="button"
      onClick={copy}
      className="inline-flex items-center gap-1 rounded-md border border-os-line px-2 py-1 text-[10px] font-semibold text-os-secondary transition hover:bg-os-raised hover:text-os-text"
    >
      {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
      {copied ? "Copied" : "Copy cue"}
    </button>
  );
}

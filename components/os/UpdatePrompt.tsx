"use client";

import { useState } from "react";
import { Download, RefreshCw, X } from "lucide-react";

export default function UpdatePrompt({
  available = false,
  version = "v0.2.0",
  downloadUrl = "/owner/apps",
}: {
  available?: boolean;
  version?: string;
  downloadUrl?: string;
}) {
  const [dismissed, setDismissed] = useState(false);

  if (!available || dismissed) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className="relative w-full max-w-md rounded-2xl border border-os-line bg-os-surface p-6 text-center shadow-2xl">
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Close"
          className="absolute top-4 right-4 rounded-lg p-1.5 text-os-muted hover:bg-os-raised hover:text-os-text"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-os-accent-soft text-os-accent">
          <RefreshCw className="h-7 w-7" />
        </div>

        <h2 className="mt-4 text-xl font-bold text-os-text">
          New Update Available ({version})
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-os-muted">
          A newer version of The Freak Gym OS is ready. Update now for the latest features and fixes.
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <a
            href={downloadUrl}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-os-accent text-xs font-semibold text-white transition hover:bg-os-accent-strong"
          >
            <Download className="h-4 w-4" />
            Update &amp; Download Now
          </a>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="inline-flex h-10 w-full items-center justify-center rounded-xl border border-os-line text-xs font-semibold text-os-muted hover:text-os-text"
          >
            Remind me later
          </button>
        </div>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";

export default function OsError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center px-6 py-16 text-center">
      <h1 className="text-2xl font-semibold tracking-tight text-os-text">Something went wrong</h1>
      <p className="mt-2.5 max-w-md text-[13px] leading-relaxed text-os-muted">
        This module hit an unexpected error while loading. Your gym data is safe — please try
        again. If the problem continues, check the Audit Log and Integrations pages.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2.5">
        <button
          type="button"
          onClick={reset}
          className="rounded-xl bg-os-accent px-5 py-2.5 text-[13px] font-semibold text-[#031018] transition hover:bg-os-accent-strong"
        >
          Try again
        </button>
        <Link
          href="/owner"
          className="rounded-xl border border-os-line px-5 py-2.5 text-[13px] font-semibold text-os-text transition hover:bg-os-raised"
        >
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}

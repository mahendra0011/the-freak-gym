"use client";

import Link from "next/link";

export default function RootError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center px-6 py-20 text-center">
      <p className="text-[11px] font-bold tracking-[0.22em] text-blue-500 uppercase">The Freak Gym</p>
      <h1 className="mt-3 text-3xl font-bold text-white">Something went wrong</h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-white/55">
        Sorry about that — this page hit an unexpected snag. Please try again, and if the problem
        keeps happening, reach us on WhatsApp and we will sort it out right away.
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-full bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-500"
        >
          Try again
        </button>
        <Link
          href="/"
          className="rounded-full border border-white/15 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
        >
          Back to home
        </Link>
      </div>
    </main>
  );
}

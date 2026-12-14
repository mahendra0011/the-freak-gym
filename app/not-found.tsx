import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Page not found",
  description: "This page could not be found at THE FREAK GYM, Jabalpur. Head back home or explore our membership plans.",
};

export default function NotFound() {
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center px-6 py-20 text-center">
      <p className="text-6xl font-black tracking-tight text-blue-500">404</p>
      <h1 className="mt-4 text-2xl font-bold text-white">This page took a rest day</h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-white/55">
        The page you are looking for could not be found — it may have moved, or the link is old.
        Head back home to explore membership plans, or start your free trial today.
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Link
          href="/"
          className="rounded-full bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-500"
        >
          Back to home
        </Link>
        <Link
          href="/#pricing"
          className="rounded-full border border-white/15 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
        >
          View membership plans
        </Link>
      </div>
    </main>
  );
}

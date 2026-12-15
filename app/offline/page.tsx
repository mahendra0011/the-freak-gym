import type { Metadata } from "next";
import Link from "next/link";
import { WifiOff } from "lucide-react";

export const metadata: Metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <span className="grid size-16 place-items-center rounded-2xl bg-os-accent-soft text-os-accent">
        <WifiOff className="h-7 w-7" />
      </span>
      <h1 className="mt-5 text-xl font-semibold tracking-tight text-os-text">You&apos;re offline</h1>
      <p className="mt-2 max-w-sm text-[13px] leading-relaxed text-os-muted">
        Once you&apos;re back online, the member app goes live again. For QR check-in at the gym,
        ask reception for a manual entry.
      </p>
      <Link
        href="/member/dashboard"
        className="mt-5 inline-flex h-10 items-center rounded-xl bg-os-accent px-5 text-[13px] font-semibold text-[#031018] transition hover:bg-os-accent-strong"
      >
        Retry
      </Link>
    </div>
  );
}

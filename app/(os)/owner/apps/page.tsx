import type { Metadata } from "next";
import Link from "next/link";
import { Download, Monitor, Smartphone, Workflow } from "lucide-react";
import PageHeader from "@/components/os/PageHeader";

export const metadata: Metadata = { title: "Apps & Software" };

const RELEASES =
  process.env.NEXT_PUBLIC_RELEASES_URL ||
  "https://github.com/mahendra0011/the-freak-gym/releases/latest/download";

export default function AppsDownloadPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader
        eyebrow="THE FREAK GYM · DISTRIBUTIONS"
        title="Apps & Software"
        subtitle="Download the Android App (APK) and Windows Desktop Software (.exe) for staff and members."
      />

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {/* Windows Desktop Software */}
        <div className="rounded-2xl border border-os-line bg-os-surface p-6 shadow-xs">
          <div className="flex items-start justify-between gap-3">
            <div className="grid size-11 place-items-center rounded-xl bg-blue-500/15 text-blue-500">
              <Monitor className="h-5 w-5" />
            </div>
            <span className="rounded-full bg-os-success-soft px-2.5 py-0.5 text-[11px] font-semibold text-os-success">
              v0.1.0 · Ready
            </span>
          </div>

          <h2 className="mt-4 text-lg font-bold text-os-text">Windows Desktop App (.exe)</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-os-muted">
            Full Electron desktop application with NSIS installer, desktop shortcut, and Reception Gate support.
          </p>

          <div className="mt-5 flex flex-wrap gap-2.5">
            <a
              href="/downloads/The-Freak-Gym-OS-Setup.exe"
              download
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-os-accent px-4 text-xs font-semibold text-white transition hover:bg-os-accent-strong"
            >
              <Download className="h-4 w-4" />
              Download Windows (.exe)
            </a>
          </div>
        </div>

        {/* Android APK */}
        <div className="rounded-2xl border border-os-line bg-os-surface p-6 shadow-xs">
          <div className="flex items-start justify-between gap-3">
            <div className="grid size-11 place-items-center rounded-xl bg-emerald-500/15 text-emerald-500">
              <Smartphone className="h-5 w-5" />
            </div>
            <span className="rounded-full bg-os-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-os-accent">
              Capacitor Android
            </span>
          </div>

          <h2 className="mt-4 text-lg font-bold text-os-text">Android App (.apk)</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-os-muted">
            Native Android wrapper built via Capacitor. Automatically compiled in GitHub Actions on every push to <code className="font-mono">main</code>.
          </p>

          <div className="mt-5 flex flex-wrap gap-2.5">
            <a
              href={`${RELEASES}/app-release.apk`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-os-line bg-os-raised px-4 text-xs font-semibold text-os-text transition hover:border-os-accent/40"
            >
              <Download className="h-4 w-4 text-os-accent" />
              Download APK
            </a>
          </div>
        </div>
      </div>

      {/* GitHub Actions CI/CD Info */}
      <div className="rounded-2xl border border-os-line bg-os-surface p-5">
        <div className="flex items-center gap-2.5">
          <Workflow className="h-4 w-4 text-os-accent" />
          <h3 className="text-sm font-semibold text-os-text">Automated Builds (GitHub Actions)</h3>
        </div>
        <p className="mt-1.5 text-xs text-os-muted">
          Workflow file <code className="font-mono text-os-text">.github/workflows/build-apps.yml</code> automatically builds both{" "}
          <code className="font-mono">app-release.apk</code> and the Windows <code className="font-mono">.exe</code> installer, then attaches both to the{" "}
          <code className="font-mono">latest</code> GitHub Release.
        </p>
        <div className="mt-3">
          <Link href="/owner" className="text-xs font-semibold text-os-accent hover:underline">
            ← Back to Overview
          </Link>
        </div>
      </div>
    </div>
  );
}

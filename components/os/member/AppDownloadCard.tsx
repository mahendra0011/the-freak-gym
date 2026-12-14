import { Download, Smartphone } from "lucide-react";

const RELEASES =
  process.env.NEXT_PUBLIC_RELEASES_URL ||
  "https://github.com/mahendra0011/the-freak-gym/releases/latest/download";
const APK_URL = `${RELEASES}/the-freak-gym.apk`;

/** Member dashboard card: Android APK download (latest GitHub Release). */
export default function AppDownloadCard() {
  return (
    <div className="rounded-2xl border border-os-accent/25 bg-gradient-to-br from-os-accent/15 to-transparent p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-os-accent">
            Android App
          </p>
          <p className="mt-1 text-[16px] font-semibold text-os-text">
            Install the app on your phone 📱
          </p>
          <p className="mt-1 max-w-md text-[11.5px] leading-relaxed text-os-muted">
            Diet plans, workouts, QR check-in and the AI coach — right on your phone, faster and offline-friendly.
            On first install, allow "unknown sources" in your browser.
          </p>
        </div>
        <Smartphone className="h-6 w-6 shrink-0 text-os-accent" />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <a
          href={APK_URL}
          className="inline-flex items-center gap-1.5 rounded-xl bg-os-accent px-4 py-2.5 text-[12px] font-bold text-[#031018] transition hover:bg-os-accent-strong"
        >
          <Download className="h-3.5 w-3.5" /> Download APK
        </a>
        <span className="inline-flex items-center text-[10.5px] text-os-muted">
          iPhone: browser menu → "Add to Home Screen"
        </span>
      </div>
    </div>
  );
}

"use client";

import { motion } from "framer-motion";
import {
  Apple,
  ArrowRight,
  Bell,
  CheckCircle2,
  ChevronRight,
  Download,
  Dumbbell,
  FileCheck2,
  Flame,
  MonitorDown,
  QrCode,
  Smartphone,
  TrendingUp,
  Wifi,
} from "lucide-react";
import { useWebsiteSections } from "@/components/providers/WebsiteProvider";

const RELEASES =
  process.env.NEXT_PUBLIC_RELEASES_URL ||
  "https://github.com/mahendra0011/the-freak-gym/releases/latest/download";
const APK_URL = `${RELEASES}/app-release.apk`;

function PhoneMockup() {
  return (
    <div className="relative mx-auto w-full max-w-[340px] sm:max-w-[380px] lg:ml-auto lg:mr-0">
      {/* Subtle aura behind phone */}
      <div className="pointer-events-none absolute -inset-x-6 -top-6 bottom-0 rounded-t-full bg-[radial-gradient(ellipse_at_top,rgba(10,140,255,0.22),transparent_70%)]" />

      {/* Straight, flat-bottom bezel rising from section bottom edge */}
      <div className="relative rounded-t-[2.75rem] border-x-[6px] border-t-[6px] border-[#1a2232] bg-[#070b11] px-1.5 pt-1.5 pb-0 shadow-[0_-24px_80px_-20px_rgba(10,140,255,0.35)] ring-1 ring-white/15">
        <div className="overflow-hidden rounded-t-[2.3rem] bg-gradient-to-b from-[#0b121c] to-[#06090f] px-4 pt-3 pb-0">
          {/* Android status bar */}
          <div className="flex items-center justify-between px-2 text-[11px] font-semibold text-white/80">
            <span className="tabular-nums">9:41</span>
            <span className="h-3 w-3 rounded-full bg-black ring-1 ring-white/15" />
            <div className="flex items-center gap-1.5">
              <div className="flex items-end gap-[1.5px]">
                <span className="h-1 w-[2px] rounded-xs bg-white/80" />
                <span className="h-1.5 w-[2px] rounded-xs bg-white/80" />
                <span className="h-2 w-[2px] rounded-xs bg-white/80" />
                <span className="h-2.5 w-[2px] rounded-xs bg-white/40" />
              </div>
              <Wifi className="h-3 w-3 text-white/80" />
              <div className="flex items-center">
                <div className="h-2.5 w-4.5 rounded-[3px] border border-white/60 p-[1.5px]">
                  <div className="h-full w-3/4 rounded-[1px] bg-[#00e676]" />
                </div>
              </div>
            </div>
          </div>

          {/* App header */}
          <div className="mt-4 flex items-center justify-between">
            <span className="text-xs font-extrabold tracking-wider text-white uppercase">
              THE <span className="text-[#0a8cff]">FREAK</span> GYM
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.06] text-white/75">
              <Bell className="h-3.5 w-3.5" />
            </span>
          </div>

          {/* Greeting + Streak pill */}
          <div className="mt-4 flex items-start justify-between gap-2">
            <div>
              <p className="text-lg font-bold tracking-tight text-white">Hi, Rahul</p>
              <p className="mt-0.5 text-[10.5px] text-white/50">
                Plan valid until 20 Dec 2026 · 24 days left
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-400/25 bg-amber-500/10 px-2.5 py-1 text-[10px] font-semibold text-amber-300">
              <Flame className="h-3 w-3 text-amber-400" />
              7-day streak
            </span>
          </div>

          {/* Today's Workout Card */}
          <div className="mt-4 rounded-2xl border border-[#0a8cff]/25 bg-gradient-to-br from-[#0a8cff]/15 via-[#0d1726] to-[#080d16] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-[#5eb5ff]">
                  <Dumbbell className="h-3.5 w-3.5" />
                  <span>Today&apos;s workout</span>
                </div>
                <p className="mt-1.5 truncate text-[13px] font-bold text-white">
                  Upper A — Chest + Back
                </p>
                <p className="mt-0.5 truncate text-[10px] text-white/50">
                  Bench Press · Lat Pulldown · Row
                </p>
              </div>
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.06] text-white/80">
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </div>
          </div>

          {/* 2 Quick Tiles */}
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
              <QrCode className="h-4 w-4 text-[#0a8cff]" />
              <p className="mt-2 text-[11px] font-semibold text-white">Check-In QR</p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
              <FileCheck2 className="h-4 w-4 text-[#00e676]" />
              <p className="mt-2 text-[11px] font-semibold text-white">Diet approved ✓</p>
            </div>
          </div>

          {/* Progress Graph Card (cut cleanly at the bottom edge of section) */}
          <div className="mt-3 rounded-t-2xl border-x border-t border-white/[0.08] bg-white/[0.03] px-3.5 pt-3.5 pb-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-white">
                <TrendingUp className="h-3.5 w-3.5 text-[#00e676]" />
                <span>Your Progress</span>
              </div>
              <span className="text-[10px] text-white/45">This Month</span>
            </div>

            <div className="relative mt-3 h-16 w-full">
              <span className="absolute right-[24%] -top-1 rounded-full bg-[#00e676] px-1.5 py-0.5 text-[9px] font-bold text-[#031018]">
                72%
              </span>
              <svg viewBox="0 0 260 64" className="h-full w-full overflow-visible" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="phoneProgGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#00e676" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#00e676" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path
                  d="M0 54 L40 48 L80 44 L120 35 L160 32 L195 20 L235 28 L260 18 L260 64 L0 64 Z"
                  fill="url(#phoneProgGrad)"
                />
                <path
                  d="M0 54 L40 48 L80 44 L120 35 L160 32 L195 20 L235 28 L260 18"
                  fill="none"
                  stroke="#00e676"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle cx="80" cy="44" r="2.5" fill="#00e676" />
                <circle cx="160" cy="32" r="2.5" fill="#00e676" />
                <circle cx="195" cy="20" r="4" fill="#00e676" stroke="#070b11" strokeWidth="1.5" />
                <circle cx="260" cy="18" r="2.5" fill="#00e676" />
              </svg>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DownloadApp() {
  const cms = useWebsiteSections();
  const dlSection = cms["Download App"];
  const dlHeading = dlSection?.heading?.trim();
  const dlSub = dlSection?.subheading?.trim();
  return (
    <section
      id="download-app"
      className="relative overflow-hidden border-t border-border bg-background pt-16 pb-0 lg:pt-20"
    >
      {/* Subtle ambient glow */}
      <div className="pointer-events-none absolute -right-24 bottom-0 h-[420px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(10,140,255,0.14),transparent_65%)]" />
      <div className="pointer-events-none absolute -left-24 top-0 h-[340px] w-[420px] rounded-full bg-[radial-gradient(circle,rgba(0,230,118,0.06),transparent_65%)]" />

      <div className="relative mx-auto grid max-w-7xl items-end gap-10 px-5 md:px-10 lg:grid-cols-12 lg:gap-12">
        {/* Left Column */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.55 }}
          className="pb-12 lg:col-span-7 lg:pb-20"
        >
          <div className="flex items-center gap-3">
            <p className="text-[11px] font-bold tracking-[0.22em] text-primary uppercase">
              Download the app
            </p>
            <span className="h-px w-10 bg-primary/40" />
          </div>

          <h2 className="mt-3 text-4xl font-extrabold leading-[1.08] tracking-tight text-foreground sm:text-5xl">
            {dlHeading ? (
              dlHeading
            ) : (
              <>
                Train smarter with
                <br />
                <span className="text-primary">The Freak Gym</span>
                <br />
                member app
              </>
            )}
          </h2>

          <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-muted-foreground">
            {dlSub ||
              "Your personalized Indian diet plan, daily workout split, instant QR gate check-in, and AI fitness coach — built exclusively for members of The Freak Gym, Sadar, Jabalpur."}
          </p>

          <div className="mt-7 flex flex-wrap gap-3">
            <a
              href={APK_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3.5 text-sm font-semibold text-primary-foreground shadow-[0_12px_28px_-10px_rgba(10,140,255,0.65)] transition hover:opacity-95"
            >
              <Smartphone className="h-4 w-4" />
              <span>Download Android App</span>
              <ChevronRight className="h-4 w-4" />
            </a>
            <a
              href="/member/dashboard"
              className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-6 py-3.5 text-sm font-semibold text-foreground transition hover:border-primary/40 hover:bg-card/80"
            >
              <MonitorDown className="h-4 w-4 text-primary" />
              <span>Open Member Web App</span>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </a>
          </div>

          <ul className="mt-7 space-y-2.5 text-[13px] text-muted-foreground">
            {[
              "Instant QR gate check-in at The Freak Gym, Sadar floor",
              "Personalized Indian diet plans & daily calorie tracking",
              "Workout logger, personal records (PRs) & AI fitness coach",
              "Track membership validity, attendance history & streaks",
            ].map((t) => (
              <li key={t} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                <span>{t}</span>
              </li>
            ))}
          </ul>

          <p className="mt-6 flex items-center gap-2 text-[11px] text-muted-foreground/80">
            <Download className="h-3.5 w-3.5" />
            <span>Free for all active Freak Gym members · Android APK &amp; iPhone PWA supported.</span>
            <Apple className="ml-1 h-3.5 w-3.5" />
          </p>
        </motion.div>

        {/* Right Column: Half Android Phone rising from the bottom edge */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.65 }}
          className="self-end lg:col-span-5"
        >
          <PhoneMockup />
        </motion.div>
      </div>
    </section>
  );
}

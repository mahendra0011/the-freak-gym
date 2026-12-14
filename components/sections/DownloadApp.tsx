"use client";

import { motion } from "framer-motion";
import { Apple, Bell, CheckCircle2, Download, Flame, MonitorDown, QrCode, Smartphone } from "lucide-react";

const RELEASES =
  process.env.NEXT_PUBLIC_RELEASES_URL ||
  "https://github.com/mahendra0011/the-freak-gym/releases/latest/download";
const APK_URL = `${RELEASES}/the-freak-gym.apk`;
const EXE_URL = `${RELEASES}/the-freak-gym-setup.exe`;

function PhoneMockup() {
  return (
    <div className="relative mx-auto w-[260px] rotate-[-4deg] sm:w-[280px]">
      {/* frame */}
      <div className="rounded-[2.6rem] border border-white/15 bg-[#05070a] p-2.5 shadow-[0_50px_120px_-30px_rgba(10,140,255,.45)]">
        <div className="overflow-hidden rounded-[2rem] bg-[#07090d]">
          {/* notch */}
          <div className="flex justify-center pt-2">
            <div className="h-5 w-24 rounded-full bg-black" />
          </div>
          <div className="space-y-3 px-4 pb-5 pt-3 text-left">
            <div>
              <p className="text-[9px] font-bold tracking-[0.18em] text-[#0a8cff] uppercase">FREAK GYM</p>
              <p className="text-[15px] font-semibold text-white">Hi, Rahul</p>
              <p className="text-[10px] text-white/45">Plan valid until 20 Dec 2026 · 24 days left</p>
            </div>
            <div className="rounded-2xl border border-[#0a8cff]/25 bg-gradient-to-br from-[#0a8cff]/15 to-transparent p-3">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-semibold text-white">Today's workout</p>
                <Flame className="h-3.5 w-3.5 text-[#0a8cff]" />
              </div>
              <p className="mt-1 text-[12px] font-semibold text-white">Upper A — Chest + Back</p>
              <p className="text-[9.5px] text-white/45">Bench Press · Lat Pulldown · Row</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5">
                <QrCode className="h-4 w-4 text-[#0a8cff]" />
                <p className="mt-1 text-[10px] font-medium text-white">Check-in QR</p>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5">
                <Bell className="h-4 w-4 text-[#00e676]" />
                <p className="mt-1 text-[10px] font-medium text-white">Diet approved ✓</p>
              </div>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5">
              <div className="flex items-center justify-between text-[9.5px] text-white/45">
                <span>Level Beast</span>
                <span>1,240 XP</span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full w-[72%] rounded-full bg-[#0a8cff]" />
              </div>
            </div>
          </div>
        </div>
      </div>
      {/* floating badge */}
      <div className="absolute -right-6 top-16 flex items-center gap-1.5 rounded-full border border-white/10 bg-[#0d1117] px-3 py-1.5 text-[10px] font-semibold text-white shadow-xl">
        <CheckCircle2 className="h-3 w-3 text-[#00e676]" /> 7-day streak 🔥
      </div>
    </div>
  );
}

export default function DownloadApp() {
  return (
    <section id="download-app" className="relative overflow-hidden py-24">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(10,140,255,0.12),transparent_60%)]" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-6 lg:grid-cols-2">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.6 }}
        >
          <p className="text-[11px] font-bold tracking-[0.22em] text-[#0a8cff] uppercase">Download the app</p>
          <h2 className="mt-3 text-4xl font-bold leading-tight text-white sm:text-5xl">
            Your gym, now in
            <br />
            <span className="text-[#0a8cff]">your pocket — download the app</span>
          </h2>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/55">
            Diet plans, workout logging, QR check-in, AI coach and progress tracking — all in one app.
            Android APK for members, Windows software for owners.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href={APK_URL}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0a8cff] px-6 py-3.5 text-sm font-bold text-[#031018] transition hover:bg-[#3aa5ff]"
            >
              <Smartphone className="h-4 w-4" /> Android APK Download
            </a>
            <a
              href={EXE_URL}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-white/[0.1]"
            >
              <MonitorDown className="h-4 w-4" /> Windows Software (.exe)
            </a>
          </div>

          <ul className="mt-8 space-y-2.5 text-[13px] text-white/60">
            {[
              "Member APK — diet, workout, QR check-in, AI coach, XP rewards",
              "Windows software — owner panel desktop app (billing, attendance)",
              "First install: allow \"unknown sources\" in your browser settings",
              "iPhone users: use \"Add to Home Screen\" from your browser (PWA)",
            ].map((t) => (
              <li key={t} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#00e676]" />
                <span>{t}</span>
              </li>
            ))}
          </ul>

          <p className="mt-6 flex items-center gap-2 text-[11px] text-white/35">
            <Download className="h-3.5 w-3.5" />
            Files are served from GitHub Releases — you always get the latest version.
            <Apple className="ml-2 h-3.5 w-3.5" />
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 32 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.6 }}
          className="relative mx-auto max-h-[340px] w-full max-w-[320px] overflow-hidden"
        >
          <PhoneMockup />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#05070a] via-[#05070a]/70 to-transparent" />
        </motion.div>
      </div>
    </section>
  );
}

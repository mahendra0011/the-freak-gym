import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, CalendarDays, Dumbbell, Flame, Medal, TrendingUp, LogOut } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { logout } from "@/app/actions/auth";

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: false },
};

const stats = [
  { label: "This week", value: "4 / 6", hint: "sessions", icon: Dumbbell },
  { label: "Streak", value: "12", hint: "days", icon: Flame },
  { label: "Volume", value: "18.4t", hint: "lifted", icon: TrendingUp },
  { label: "PRs", value: "03", hint: "this month", icon: Medal },
];

const week = [
  { day: "Mon", focus: "Push", done: true },
  { day: "Tue", focus: "Pull", done: true },
  { day: "Wed", focus: "Legs", done: true },
  { day: "Thu", focus: "Rest", done: false },
  { day: "Fri", focus: "Push", done: false },
  { day: "Sat", focus: "Pull", done: false },
  { day: "Sun", focus: "Active", done: false },
];

export default async function DashboardPage() {
  const user = await requireUser();
  const firstName = user.name.split(" ")[0] || "Freak";

  return (
    <main className="relative min-h-dvh bg-[#05070a] px-4 py-10 text-white sm:px-6 lg:px-10">
      <div className="pointer-events-none absolute -top-40 right-0 size-[480px] rounded-full bg-[#0a8cff]/15 blur-[140px]" />

      <div className="relative mx-auto max-w-5xl">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-accent text-[11px] font-bold tracking-[0.3em] text-[#0a8cff] uppercase">
              THE FREAK GYM
            </p>
            <h1 className="mt-1 font-display text-4xl uppercase sm:text-5xl">
              Welcome, <span className="text-transparent [-webkit-text-stroke:1.5px_#ffffff]">{firstName}</span>
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <form action={logout}>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-full border border-white/12 px-4 py-2.5 text-xs font-semibold text-white/70 transition hover:border-[#ff4d4d]/50 hover:text-white"
              >
                <LogOut className="h-4 w-4" /> Logout
              </button>
            </form>
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-full border border-white/12 px-4 py-2.5 text-xs font-semibold text-white/70 transition hover:border-[#0a8cff]/50 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" /> Back to site
            </Link>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map(({ label, value, hint, icon: Icon }) => (
            <div
              key={label}
              className="rounded-2xl border border-white/10 bg-[#0b0f14] p-5 shadow-[0_20px_60px_-40px_rgba(10,140,255,.6)]"
            >
              <div className="flex items-center justify-between text-white/45">
                <span className="font-accent text-[10px] font-bold tracking-[0.2em] uppercase">
                  {label}
                </span>
                <Icon className="h-4 w-4 text-[#0a8cff]" />
              </div>
              <p className="mt-4 font-display text-3xl leading-none">{value}</p>
              <p className="mt-1 text-[11px] text-white/40">{hint}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-[#0b0f14] p-6 lg:col-span-2">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-[#00e676]" />
              <h2 className="font-accent text-[11px] font-bold tracking-[0.2em] text-white/70 uppercase">
                This week
              </h2>
            </div>
            <div className="mt-5 grid grid-cols-4 gap-2 sm:grid-cols-7">
              {week.map((d) => (
                <div
                  key={d.day}
                  className={`rounded-xl border p-3 text-center transition ${
                    d.done
                      ? "border-[#00e676]/35 bg-[#00e676]/10"
                      : "border-white/8 bg-white/[0.02]"
                  }`}
                >
                  <p className="font-accent text-[10px] tracking-widest text-white/45 uppercase">
                    {d.day}
                  </p>
                  <p className="mt-2 text-xs font-semibold text-white/85">{d.focus}</p>
                  <span
                    className={`mt-2 mx-auto block h-1.5 w-1.5 rounded-full ${
                      d.done ? "bg-[#00e676]" : "bg-white/20"
                    }`}
                  />
                </div>
              ))}
            </div>
            <p className="mt-5 text-xs leading-relaxed text-white/45">
              Ye ek demo dashboard hai. Real data (attendance, workouts, payments)
              backend connect karne ke baad aayega.
            </p>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-[#0a8cff]/30 bg-gradient-to-b from-[#0a8cff]/15 to-transparent p-6">
            <div>
              <p className="font-accent text-[10px] font-bold tracking-[0.2em] text-[#00b4ff] uppercase">
                Next up
              </p>
              <p className="mt-3 font-display text-2xl leading-tight uppercase">
                Push Day
                <br />
                <span className="text-white/45">6:30 PM</span>
              </p>
            </div>
            <button className="mt-6 rounded-xl bg-[#0a8cff] py-3 font-display text-sm tracking-wider text-[#031018] uppercase shadow-[0_10px_40px_-12px_rgba(10,140,255,.9)] transition hover:shadow-[0_18px_60px_-12px_rgba(10,140,255,1)]">
              Check in
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}

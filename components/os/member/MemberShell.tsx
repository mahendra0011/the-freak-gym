"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Calculator,
  CalendarDays,
  CreditCard,
  Globe,
  Home,
  Lock,
  LogOut,
  QrCode,
  Unlock,
} from "lucide-react";
import { logout } from "@/app/actions/auth";
import { cn } from "@/lib/utils";

const PIN_KEY = "freak_app_pin";
const UNLOCK_KEY = "freak_app_unlocked";

const NAV = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/dashboard#membership", label: "My Membership", icon: CreditCard },
  { href: "/dashboard#visits", label: "Attendance", icon: CalendarDays },
  { href: "/dashboard#classes", label: "Classes", icon: QrCode },
  { href: "/tools/calculators", label: "Calculators", icon: Calculator },
  { href: "/", label: "Gym Website", icon: Globe },
] as const;

const BOTTOM = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/dashboard#membership", label: "Plan", icon: CreditCard },
  { href: "/dashboard#visits", label: "Visits", icon: CalendarDays },
  { href: "/dashboard#classes", label: "Classes", icon: QrCode },
  { href: "/tools/calculators", label: "Tools", icon: Calculator },
] as const;

export default function MemberShell({
  name,
  memberCode,
  children,
}: {
  name: string;
  memberCode?: string | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  // App lock (G4): 4-digit PIN stored on this device only.
  const [hasPin] = useState(
    () => typeof window !== "undefined" && !!window.localStorage.getItem(PIN_KEY)
  );
  const [locked, setLocked] = useState(
    () =>
      typeof window !== "undefined" &&
      !!window.localStorage.getItem(PIN_KEY) &&
      window.sessionStorage.getItem(UNLOCK_KEY) !== "1"
  );
  const [pinInput, setPinInput] = useState("");
  const [lockError, setLockError] = useState<string | null>(null);

  const unlock = () => {
    const stored = window.localStorage.getItem(PIN_KEY);
    if (stored && btoa(pinInput) === stored) {
      window.sessionStorage.setItem(UNLOCK_KEY, "1");
      setLocked(false);
      setPinInput("");
      setLockError(null);
    } else {
      setLockError("Galat PIN — dobara try karo");
    }
  };

  const togglePin = () => {
    if (hasPin) {
      window.localStorage.removeItem(PIN_KEY);
      window.sessionStorage.removeItem(UNLOCK_KEY);
      window.location.reload();
      return;
    }
    const pin = window.prompt("4-digit PIN set karo (app lock ke liye):");
    if (pin && /^\d{4}$/.test(pin)) {
      window.localStorage.setItem(PIN_KEY, btoa(pin));
      window.sessionStorage.setItem(UNLOCK_KEY, "1");
      window.location.reload();
    } else if (pin) {
      window.alert("PIN sirf 4 digits ka hona chahiye");
    }
  };

  const sidebar = (
    <>
      <div className="flex h-16 items-center gap-2.5 border-b border-white/[0.07] px-5">
        <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#0a8cff] text-[15px] font-semibold tracking-[-0.01em] leading-none text-[#031018]">
          F
        </span>
        <span className="leading-none">
          <span className="block font-semibold tracking-[-0.02em] text-[15px] tracking-tight text-white">
            THE FREAK <span className="text-[#0a8cff]">GYM</span>
          </span>
          <span className="mt-1 block font-accent text-[9px] tracking-[0.16em] text-white/40 uppercase">
            Member App
          </span>
        </span>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = href === "/dashboard" && pathname === "/dashboard";
          return (
            <Link
              key={label}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-colors",
                active
                  ? "bg-[#0a8cff]/12 text-white"
                  : "text-white/55 hover:bg-white/[0.04] hover:text-white"
              )}
            >
              <Icon className={cn("h-4 w-4 shrink-0", active ? "text-[#0a8cff]" : "text-white/40 group-hover:text-white/70")} />
              {label}
              {active && (
                <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#0a8cff] shadow-[0_0_10px_2px_rgba(10,140,255,.7)]" />
              )}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-white/[0.07] p-4">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#0a8cff]/30 bg-[#0a8cff]/10 text-xs font-bold text-[#7cc4ff]">
            {initials}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-white">{name}</p>
            <p className="text-[10px] tracking-wide text-white/40 uppercase">
              {memberCode ?? "Member"}
            </p>
          </div>
          <button
            type="button"
            onClick={togglePin}
            aria-label={hasPin ? "Remove app lock" : "Set app lock PIN"}
            title={hasPin ? "App lock ON — click to remove" : "Set 4-digit app lock PIN"}
            className={cn(
              "rounded-md p-2 transition hover:bg-white/5",
              hasPin ? "text-amber-400" : "text-white/40 hover:text-white"
            )}
          >
            {hasPin ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
          </button>
          <form action={logout}>
            <button
              type="submit"
              aria-label="Logout"
              className="rounded-md p-2 text-white/40 transition hover:bg-white/5 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </>
  );

  return (
    <div className="min-h-dvh bg-[#05070a] text-white">
      {locked && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#05070a]/97 p-5 backdrop-blur-xl">
          <div className="w-full max-w-xs text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-[#0a8cff]/30 bg-[#0a8cff]/10">
              <Lock className="h-6 w-6 text-[#0a8cff]" />
            </span>
            <h2 className="mt-4 text-[19px] font-semibold tracking-[-0.02em]">App Locked</h2>
            <p className="mt-1 text-[11px] text-white/40">Apna 4-digit PIN daalo</p>
            <form
              className="mt-4 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                unlock();
              }}
            >
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ""))}
                placeholder="••••"
                aria-label="PIN"
                className="h-11 flex-1 rounded-lg border border-white/15 bg-white/[0.04] text-center text-lg tracking-[0.5em] text-white focus:border-[#0a8cff]/60 focus:outline-none"
              />
              <button type="submit" className="rounded-lg bg-[#0a8cff] px-4 text-[12px] font-semibold text-[#031018]">
                Unlock
              </button>
            </form>
            {lockError && <p className="mt-2 text-[11px] text-[#ff8a8a]">{lockError}</p>}
            <p className="mt-3 text-[10px] text-white/25">PIN is device par hi save hota hai.</p>
          </div>
        </div>
      )}

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-white/[0.07] bg-[#070b10] lg:flex">
        {sidebar}
      </aside>

      {/* Mobile topbar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/[0.07] bg-[#05070a]/90 px-4 backdrop-blur-xl lg:hidden">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#0a8cff] text-[14px] font-semibold leading-none text-[#031018]">
            F
          </span>
          <span className="text-[13px] font-semibold">
            THE FREAK <span className="text-[#0a8cff]">GYM</span>
          </span>
        </div>
        <form action={logout}>
          <button
            type="submit"
            aria-label="Logout"
            className="rounded-lg border border-white/10 p-2 text-white/60"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </form>
      </header>

      <div className="pb-20 lg:pl-64 lg:pb-0">{children}</div>

      {/* Mobile bottom nav (plan: Home · Diet · Workout · Progress · Profile) */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.07] bg-[#070b10]/95 backdrop-blur-xl lg:hidden">
        <div className="grid grid-cols-5">
          {BOTTOM.map(({ href, label, icon: Icon }) => {
            const active = href === "/dashboard" && pathname === "/dashboard";
            return (
              <Link
                key={label}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium transition-colors",
                  active ? "text-[#0a8cff]" : "text-white/40"
                )}
              >
                <Icon className="h-[18px] w-[18px]" />
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

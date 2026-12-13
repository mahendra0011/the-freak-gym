"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarClock,
  Home,
  IndianRupee,
  LogOut,
  QrCode,
  User,
} from "lucide-react";
import { logout } from "@/app/actions/auth";
import { cn } from "@/lib/utils";
import ThemeToggle from "@/components/os/ThemeToggle";

const NAV = [
  { href: "/member/dashboard", label: "Home", icon: Home },
  { href: "/member/membership", label: "Membership", icon: IndianRupee },
  { href: "/member/qr", label: "Check-in", icon: QrCode },
  { href: "/member/attendance", label: "Attendance", icon: CalendarClock },
  { href: "/member/profile", label: "Profile", icon: User },
] as const;

export default function MemberChrome({
  userName,
  children,
}: {
  userName: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const initials = userName
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div data-os className="os-app-bg min-h-dvh text-os-text">
      <header className="os-glass sticky top-0 z-30 border-b border-os-line">
        <div className="flex items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/member/dashboard" className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-os-accent text-[11px] font-bold tracking-tight text-[#031018] shadow-[0_6px_16px_-8px_var(--os-accent)]">
              FG
            </span>
            <span className="text-[14px] font-semibold tracking-[-0.02em]">
              FREAK <span className="text-os-accent">GYM</span>
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-2 rounded-lg border border-os-line bg-os-raised/60 px-3 py-1.5 text-xs text-os-secondary sm:flex">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-os-accent/20 text-[9px] font-bold text-os-accent">
                {initials}
              </span>
              {userName}
            </span>
            <ThemeToggle />
            <form action={logout}>
              <button
                type="submit"
                className="flex items-center gap-2 rounded-lg border border-os-line bg-os-raised/60 px-2.5 py-1.5 text-xs text-os-danger transition hover:border-os-danger/40 hover:bg-os-danger/10"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-28 pt-5 sm:px-6">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-os-line bg-os-nav/95 backdrop-blur-xl lg:hidden">
        <div className="flex items-center justify-around px-2 py-1.5">
          {NAV.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "relative flex flex-col items-center gap-1 px-3 py-2 text-[10px] transition-colors",
                  isActive ? "text-os-accent" : "text-os-muted hover:text-os-text"
                )}
              >
                <span
                  className={cn(
                    "absolute -top-1.5 h-0.5 w-6 rounded-full bg-os-accent transition-opacity",
                    isActive ? "opacity-100" : "opacity-0"
                  )}
                />
                <item.icon className="h-[18px] w-[18px]" />
                <span className="font-medium">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

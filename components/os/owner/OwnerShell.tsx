"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bell,
  CalendarDays,
  ChevronDown,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  MapPin,
  MessageSquare,
  Package,
  Plus,
  Search,
  Settings,
  Tags,
  Target,
  UserCog,
  Users,
  Wallet,
  QrCode,
  Home,
} from "lucide-react";
import { logout } from "@/app/actions/auth";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/owner", label: "Dashboard", icon: LayoutDashboard },
  { href: "/owner/members", label: "Members", icon: Users },
  { href: "/owner/attendance", label: "Attendance", icon: QrCode },
  { href: "/owner/billing", label: "Billing", icon: IndianRupee },
  { href: "/owner/plans", label: "Plans", icon: Tags },
  { href: "/owner/classes", label: "Classes / PT", icon: CalendarDays },
  { href: "/owner/leads", label: "Leads", icon: Target },
  { href: "/owner/messages", label: "Messages", icon: MessageSquare },
  { href: "/owner/reports", label: "Reports", icon: BarChart3 },
  { href: "/owner/expenses", label: "Expenses", icon: Wallet },
  { href: "/owner/inventory", label: "Inventory", icon: Package },
  { href: "/owner/staff", label: "Staff", icon: UserCog },
  { href: "/owner/settings", label: "Settings", icon: Settings },
] as const;

const MOBILE_NAV = [
  { href: "/owner", label: "Home", icon: Home },
  { href: "/owner/members", label: "Members", icon: Users },
  { href: "/owner/attendance", label: "Check-in", icon: QrCode },
  { href: "/owner/billing", label: "Collect", icon: IndianRupee },
  { href: "/owner/settings", label: "More", icon: Settings },
] as const;

function isActive(pathname: string, href: string) {
  return href === "/owner" ? pathname === "/owner" : pathname.startsWith(href);
}

export default function OwnerShell({
  user,
  children,
}: {
  user: { name: string; role: string };
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="min-h-dvh bg-[#05070a] text-white">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-white/[0.07] bg-[#070b10] lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-white/[0.07] px-5">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#0a8cff] font-display text-lg leading-none text-[#031018]">
            F
          </span>
          <span className="leading-none">
            <span className="block font-display text-[15px] tracking-tight text-white">
              FREAK <span className="text-[#0a8cff]">OS</span>
            </span>
            <span className="mt-1 block font-accent text-[9px] tracking-[0.16em] text-white/40 uppercase">
              Owner Panel
            </span>
          </span>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-colors",
                  active
                    ? "bg-[#0a8cff]/12 text-white"
                    : "text-white/55 hover:bg-white/[0.04] hover:text-white"
                )}
              >
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    active ? "text-[#0a8cff]" : "text-white/40 group-hover:text-white/70"
                  )}
                />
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
              <p className="truncate text-[13px] font-semibold text-white">{user.name}</p>
              <p className="text-[10px] tracking-wide text-white/40 uppercase">{user.role}</p>
            </div>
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
      </aside>

      <div className="lg:pl-64">
        {/* Top bar */}
        <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#05070a]/85 backdrop-blur-xl">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2 lg:hidden">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#0a8cff] font-display text-base leading-none text-[#031018]">
                F
              </span>
              <span className="font-display text-sm text-white">
                FREAK <span className="text-[#0a8cff]">OS</span>
              </span>
            </div>

            <label className="relative hidden max-w-sm flex-1 items-center md:flex">
              <Search className="pointer-events-none absolute left-3 h-4 w-4 text-white/30" />
              <input
                type="search"
                placeholder="Search member, phone, invoice…"
                className="h-9 w-full rounded-lg border border-white/[0.08] bg-white/[0.03] pl-9 pr-3 text-[13px] text-white placeholder:text-white/30 focus:border-[#0a8cff]/50 focus:outline-none"
              />
            </label>

            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                className="hidden items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[12px] text-white/60 transition hover:text-white sm:flex"
              >
                <MapPin className="h-3.5 w-3.5 text-[#0a8cff]" />
                Sadar Main
                <ChevronDown className="h-3 w-3 text-white/30" />
              </button>

              <Link
                href="/owner/members"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0a8cff] px-3 py-2 text-[12px] font-semibold text-[#031018] transition hover:bg-[#2ba0ff]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Quick Add</span>
              </Link>

              <button
                type="button"
                aria-label="Notifications"
                className="relative rounded-lg border border-white/[0.08] bg-white/[0.03] p-2 text-white/60 transition hover:text-white"
              >
                <Bell className="h-4 w-4" />
                <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#00e676]" />
              </button>

              <form action={logout} className="lg:hidden">
                <button
                  type="submit"
                  aria-label="Logout"
                  className="rounded-lg border border-white/[0.08] bg-white/[0.03] p-2 text-white/60 transition hover:text-white"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        </header>

        <main className="px-4 pb-24 pt-5 sm:px-6 lg:px-8 lg:pb-10">{children}</main>
      </div>

      {/* Mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.07] bg-[#070b10]/95 backdrop-blur-xl lg:hidden">
        <div className="grid grid-cols-5">
          {MOBILE_NAV.map(({ href, label, icon: Icon }) => {
            const active = isActive(pathname, href);
            return (
              <Link
                key={href}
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

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Apple,
  Bell,
  CalendarClock,
  CalendarDays,
  Dumbbell,
  History,
  Home,
  Heart,
  Inbox,
  IndianRupee,
  LogOut,
  Menu,
  MessageSquare,
  QrCode,
  Receipt,
  ScanLine,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  TrendingUp,
  Trophy,
  User,
  Users,
  X,
} from "lucide-react";
import { logout } from "@/app/actions/auth";
import { cn } from "@/lib/utils";
import ThemeToggle from "@/components/os/ThemeToggle";
import { normalizeLang, t, type MemberLang } from "@/lib/os/i18n";

const NAV = [
  { href: "/member/dashboard", labelKey: "home", icon: Home },
  { href: "/member/diet", labelKey: "diet", icon: Apple },
  { href: "/member/workout", labelKey: "workout", icon: Dumbbell },
  { href: "/member/progress", labelKey: "progress", icon: TrendingUp },
  { href: "/member/wellness", labelKey: "wellness", icon: Activity },
  { href: "/member/classes", labelKey: "classes", icon: CalendarDays },
  { href: "/member/challenges", labelKey: "challenges", icon: Trophy },
  { href: "/member/community", labelKey: "community", icon: Users },
  { href: "/member/inbox", labelKey: "inbox", icon: Inbox },
  { href: "/member/chat", labelKey: "chat", icon: MessageSquare },
  { href: "/member/notifications", labelKey: "notifications", icon: Bell },
  { href: "/member/ai-coach", labelKey: "aiCoach", icon: Sparkles },
  { href: "/member/onboarding", labelKey: "onboarding", icon: User },
  { href: "/member/membership", labelKey: "membership", icon: IndianRupee },
  { href: "/member/store", labelKey: "store", icon: ShoppingBag },
  { href: "/member/store?tab=cart", labelKey: "cart", icon: ShoppingCart },
  { href: "/member/store?tab=orders", labelKey: "myOrders", icon: Receipt },
  { href: "/member/store?tab=wishlist", labelKey: "wishlist", icon: Heart },
  { href: "/member/qr", labelKey: "checkinQr", icon: QrCode },
{ href: "/member/scan", labelKey: "scanGate", icon: ScanLine },
  { href: "/member/attendance", labelKey: "attendance", icon: CalendarClock },
  { href: "/member/history", labelKey: "history", icon: History },
  { href: "/member/wearables", labelKey: "wearables", icon: Activity },
  { href: "/member/profile", labelKey: "profile", icon: User },
] as const;

/** Sidebar menu groups: Product = store-related items, everything else = Gym. */
const PRODUCT_HREFS = new Set<string>([
  "/member/store",
  "/member/store?tab=cart",
  "/member/store?tab=orders",
  "/member/store?tab=wishlist",
]);

export default function MemberChrome({
  userName,
  unread = 0,
  lang = "en",
  gymName = "THE FREAK GYM",
  gymLogo = "/images/logo-thumb.webp",
  children,
}: {
  userName: string;
  unread?: number;
  lang?: MemberLang;
  gymName?: string;
  gymLogo?: string;
  children: React.ReactNode;
}) {
  const L = normalizeLang(lang);
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuTab, setMenuTab] = useState<"gym" | "product">(() =>
    pathname.startsWith("/member/store") ? "product" : "gym"
  );
  const initials = userName
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const activeItem =
    NAV.find(
      (item) => pathname === item.href || pathname.startsWith(`${item.href}/`)
    ) ?? NAV[0];

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [drawerOpen]);

  const sidebarContent = (mobile = false) => (
    <>
      {/* Brand */}
      <div className="flex items-center gap-2.5 border-b border-os-line px-4 py-4">
        <img
          src={gymLogo}
          alt={gymName}
          className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-os-line"
        />
        <span className="min-w-0">
          <span className="block truncate text-[14px] font-semibold tracking-[-0.02em] text-os-text">
            {gymName}
          </span>
          <span className="block text-[9px] font-semibold tracking-[0.18em] text-os-muted uppercase">
            {t(L, "memberApp")}
          </span>
        </span>
        {mobile && (
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setDrawerOpen(false)}
            className="ml-auto rounded-lg border border-os-line bg-os-raised/60 p-2 text-os-secondary"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Nav */}
      <nav data-lenis-prevent className="flex-1 overflow-y-auto px-3 py-4" aria-label="Member">
        <p className="px-2 pb-2 text-[10px] font-bold tracking-[0.18em] text-os-muted uppercase">
          {t(L, "menu")}
        </p>
        {/* Gym | Product switch - matches Admin Panel style */}
        <div className="mb-3 grid grid-cols-2 gap-1 rounded-xl border border-os-line bg-os-surface-inset/80 p-1">
          {(
            [
              { id: "gym", label: "Gym", icon: Dumbbell },
              { id: "product", label: "Product", icon: ShoppingBag },
            ] as const
          ).map((g) => {
            const GIcon = g.icon;
            const active = menuTab === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => setMenuTab(g.id)}
                aria-pressed={active}
                className={cn(
                  "inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-semibold transition-all",
                  active
                    ? "bg-gradient-to-b from-os-accent to-[#0070d6] text-white shadow-[0_2px_10px_rgba(10,140,255,0.35)]"
                    : "text-os-muted hover:bg-os-raised/60 hover:text-os-text"
                )}
              >
                <GIcon className="h-3 w-3 shrink-0" />
                <span>{g.label}</span>
              </button>
            );
          })}
        </div>
        <div className="space-y-1">
          {NAV.filter((item) =>
            menuTab === "product" ? PRODUCT_HREFS.has(item.href) : !PRODUCT_HREFS.has(item.href)
          ).map((item) => {
            const isActive = item.href.includes("?")
              ? false
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                onClick={() => setDrawerOpen(false)}
                className={cn(
                  "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors",
                  isActive
                    ? "bg-os-accent/12 text-os-text"
                    : "text-os-secondary hover:bg-os-raised hover:text-os-text"
                )}
              >
                <span
                  className={cn(
                    "absolute top-1/2 left-0 h-4 w-0.5 -translate-y-1/2 rounded-full bg-os-accent transition-opacity",
                    isActive ? "opacity-100" : "opacity-0"
                  )}
                />
                <item.icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    isActive
                      ? "text-os-accent"
                      : "text-os-muted group-hover:text-os-secondary"
                  )}
                />
                <span className="truncate">{t(L, item.labelKey)}</span>
                {item.href === "/member/notifications" && unread > 0 ? (
                  <span className="ml-auto rounded-full bg-os-accent px-1.5 py-0.5 text-[9px] font-bold text-[#031018]">
                    {unread > 9 ? "9+" : unread}
                  </span>
                ) : isActive ? (
                  <span className="ml-auto h-1.5 w-1.5 rounded-full bg-os-accent" />
                ) : null}
              </Link>
            );
          })}
        </div>

        <div className="mt-6 rounded-2xl border border-os-line bg-gradient-to-br from-os-accent-soft to-transparent p-4">
          <p className="text-[12px] font-semibold text-os-text">Show QR at the gate</p>
          <p className="mt-1 text-[11px] leading-relaxed text-os-muted">
            Scan your QR on the Check-in page to enter - attendance is marked automatically.
          </p>
          <Link
            href="/member/qr"
            onClick={() => setDrawerOpen(false)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-os-accent px-3 py-1.5 text-[11px] font-semibold text-[#031018] transition hover:bg-os-accent-strong"
          >
            <QrCode className="h-3.5 w-3.5" /> My QR code
          </Link>
        </div>
      </nav>

      {/* User footer */}
      <div className="border-t border-os-line p-3">
        <div className="flex items-center gap-2.5 px-1 py-1">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-os-accent/30 bg-os-accent/10 text-[11px] font-bold text-os-accent">
            {initials}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-os-text">{userName}</p>
            <p className="text-[10px] tracking-wide text-os-muted uppercase">Member</p>
          </div>
          <form action={logout}>
            <button
              type="submit"
              aria-label="Logout"
              title="Logout"
              className="rounded-lg p-2 text-os-muted transition hover:bg-os-danger-soft hover:text-os-danger"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </>
  );

  return (
    <div data-os className="os-app-bg min-h-dvh text-os-text">
      {/* Desktop sidebar */}
      <aside className="os-sidebar fixed inset-y-0 left-0 z-40 hidden w-[264px] flex-col border-r border-os-line lg:flex">
        {sidebarContent()}
      </aside>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setDrawerOpen(false)}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />
          <aside className="os-sidebar animate-slide-right absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-os-line shadow-2xl">
            {sidebarContent(true)}
          </aside>
        </div>
      )}

      <div className="lg:pl-[264px]">
        <header className="os-glass sticky top-0 z-30 border-b border-os-line">
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-os-accent/45 to-transparent"
          />
          <div className="flex h-14 items-center gap-3 px-4 sm:px-6">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setDrawerOpen(true)}
              className="rounded-lg border border-os-line bg-os-raised/60 p-2 text-os-secondary lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <Link href="/member/dashboard" className="flex items-center gap-2.5 lg:hidden">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-os-accent text-[11px] font-bold tracking-tight text-[#031018]">
                FG
              </span>
              <span className="text-[14px] font-semibold tracking-[-0.02em]">
                FREAK <span className="text-os-accent">GYM</span>
              </span>
            </Link>

            <div className="hidden min-w-0 items-center gap-1.5 text-[12px] lg:flex">
              <span className="text-os-muted">{t(L, "memberApp")}</span>
              <span className="text-os-muted">›</span>
              <span className="truncate font-semibold text-os-text">{t(L, activeItem.labelKey)}</span>
            </div>

            <div className="ml-auto flex items-center gap-2">
              <span className="hidden items-center gap-2 rounded-lg border border-os-line bg-os-raised/60 px-3 py-1.5 text-xs text-os-secondary md:flex">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-os-accent/20 text-[9px] font-bold text-os-accent">
                  {initials}
                </span>
                <span className="max-w-32 truncate">{userName}</span>
              </span>
              <ThemeToggle />
              <form action={logout} className="lg:hidden">
                <button
                  type="submit"
                  aria-label="Logout"
                  className="flex items-center gap-2 rounded-lg border border-os-line bg-os-raised/60 px-2.5 py-1.5 text-xs text-os-danger transition hover:border-os-danger/40 hover:bg-os-danger/10"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </form>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-3xl px-4 pb-10 pt-5 sm:px-6">
          {children}
        </main>
      </div>
    </div>
  );
}

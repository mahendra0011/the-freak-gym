"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Lenis from "lenis";
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CalendarCheck,
  ChevronDown,
  ChevronRight,
  Dumbbell,
  FileText,
  IndianRupee,
  Keyboard,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  MapPin,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { logout } from "@/app/actions/auth";
import { searchMembersAction } from "@/app/actions/members";
import { cn } from "@/lib/utils";
import { OWNER_NAV, QUICK_ADD, ownerCanSee } from "@/lib/os/nav";
import type { NotificationRow } from "@/lib/os/notifications";
import CommandPalette from "@/components/os/CommandPalette";
import ThemeToggle from "@/components/os/ThemeToggle";

type SearchHit = { id: string; name: string; phone: string | null; memberCode: string };

function isActive(pathname: string, href: string) {
  if (href.includes("#")) return false;
  const cleanHref = href.split("?")[0];
  return cleanHref === "/owner" || cleanHref === "/owner/store"
    ? pathname === cleanHref
    : pathname.startsWith(cleanHref);
}

export default function OwnerShell({
  user,
  perms = [],
  branches = [],
  attentionCount = 0,
  notifications = [],
  unreadNotifCount = 0,
  children,
}: {
  user: { name: string; role: string };
  perms?: readonly string[];
  branches?: { id: string; name: string }[];
  attentionCount?: number;
  notifications?: NotificationRow[];
  unreadNotifCount?: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const [collapsed, setCollapsed] = useState(false);
  const [sidebarMode, setSidebarMode] = useState<"gym" | "store" | "staff">(() => {
    if (pathname.startsWith("/owner/store")) return "store";
    if (pathname.startsWith("/owner/staff")) return "staff";
    return "gym";
  });

  useEffect(() => {
    if (pathname.startsWith("/owner/store")) {
      setSidebarMode("store");
    } else if (pathname.startsWith("/owner/staff")) {
      setSidebarMode("staff");
    } else if (
      !pathname.startsWith("/owner/attendance") &&
      !pathname.startsWith("/owner/pt") &&
      !pathname.startsWith("/owner/audit")
    ) {
      setSidebarMode("gym");
    }
  }, [pathname]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [branchOpen, setBranchOpen] = useState(false);
  // CRM data is gym-wide (all branches combined) — the header label is
  // informational only, never a filter that silently does nothing.
  const branchLabel =
    branches.length === 0 ? "All branches" : branches.length === 1 ? branches[0].name : "All branches";
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const gRef = useRef(0);

  const canSee = (perm: string | null) => ownerCanSee(user.role, perm, perms);

  const groups = useMemo(
    () =>
      OWNER_NAV.map((g) => ({
        ...g,
        items: g.items.filter((i) => ownerCanSee(user.role, i.perm, perms)),
      })).filter((g) => g.items.length > 0),
    [perms, user.role]
  );

  const visibleQuick = QUICK_ADD.filter((q) => canSee(q.perm));

  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const crumb = useMemo(() => {
    const flat = OWNER_NAV.flatMap((g) => g.items);
    const match = flat
      .filter((i) => isActive(pathname, i.href))
      .sort((a, b) => b.href.length - a.href.length)[0];
    return match?.label ?? "Dashboard";
  }, [pathname]);

  // Highlight only the most specific matching destination (e.g. gate, not
  // both Attendance and Gate Screen).
  const activeHref = useMemo(() => {
    const items = groups.flatMap((g) => g.items);
    return items
      .filter((i) => isActive(pathname, i.href))
      .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  }, [groups, pathname]);

  // Restore collapse preference
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (localStorage.getItem("freak:rail") === "collapsed") setCollapsed(true);
  }, []);
  useEffect(() => {
    localStorage.setItem("freak:rail", collapsed ? "collapsed" : "expanded");
  }, [collapsed]);

  const mainRef = useRef<HTMLElement>(null);
  const mainContentRef = useRef<HTMLDivElement>(null);
  const mainLenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    const main = mainRef.current;
    const content = mainContentRef.current;
    if (!main || !content) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (getComputedStyle(main).overflowY !== "auto") return;

    const lenis = new Lenis({
      wrapper: main,
      content,
      autoRaf: true,
      lerp: 0.08,
      smoothWheel: true,
      wheelMultiplier: 1.1,
      syncTouch: false,
      overscroll: false,
    });
    mainLenisRef.current = lenis;
    return () => {
      mainLenisRef.current = null;
      lenis.destroy();
    };
  }, []);

  useEffect(() => {
    if (mainLenisRef.current) {
      mainLenisRef.current.scrollTo(0, { immediate: true });
    } else if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [pathname]);

  // Keyboard: "/" focus search, "[" toggle rail
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;
      if (e.key === "/" && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
      }
      if (e.key === "[" && !typing && !e.metaKey && !e.ctrlKey) {
        setCollapsed((c) => !c);
      }
      if (e.key === "?" && !typing) {
        e.preventDefault();
        setShortcutsOpen((o) => !o);
      }
      // "g then x" navigation chords
      if (e.key.toLowerCase() === "g" && !typing && !e.metaKey && !e.ctrlKey) {
        gRef.current = Date.now();
        return;
      }
      if (!typing && Date.now() - gRef.current < 900) {
        const GO: Record<string, string> = {
          d: "/owner",
          m: "/owner/members",
          b: "/owner/billing",
          a: "/owner/attendance",
          l: "/owner/leads",
          r: "/owner/reports",
          s: "/owner/settings",
        };
        const dest = GO[e.key.toLowerCase()];
        if (dest) {
          e.preventDefault();
          gRef.current = 0;
          router.push(dest);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  // Debounced member search
  useEffect(() => {
    if (query.trim().length < 2) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      const res = await searchMembersAction(query);
      if (!cancelled) {
        setHits(res);
        setSearchOpen(true);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query]);

  // Close overlays on route change
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDrawerOpen(false);
    setQuickOpen(false);
    setBranchOpen(false);
    setSearchOpen(false);
    setProfileOpen(false);
  }, [pathname]);

  const logo = (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-os-accent text-[16px] leading-none font-bold tracking-tight text-[#031018] shadow-[0_6px_18px_-8px_var(--os-accent)]">
      F
    </span>
  );

  const navContent = (opts?: { mobile?: boolean }) => {
    const rail = collapsed && !opts?.mobile;
    return (
      <>
        <div
          className={cn(
            "flex h-16 items-center border-b border-os-line",
            rail ? "justify-center px-2" : "gap-2.5 px-4"
          )}
        >
          <Link href="/owner" className="flex items-center gap-2.5">
            <img
              src="/images/logo-thumb.webp"
              alt="The Freak Gym"
              className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-os-line"
            />
            {!rail && (
              <span className="leading-none">
                <span className="block text-[15px] font-bold tracking-[-0.02em] text-os-text">
                  FREAK <span className="text-os-accent">OS</span>
                </span>
                <span className="mt-1 block text-[9px] font-semibold tracking-[0.18em] text-os-muted uppercase">
                  Owner Panel
                </span>
              </span>
            )}
          </Link>
          {opts?.mobile ? (
            <button
              type="button"
              aria-label="Close menu"
              onClick={() => setDrawerOpen(false)}
              className="ml-auto rounded-md p-1.5 text-os-muted transition hover:text-os-text"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={`${collapsed ? "Expand" : "Collapse"} sidebar  [ ]`}
              className={cn(
                "os-focus ml-auto hidden rounded-md p-1.5 text-os-muted transition hover:bg-os-raised hover:text-os-text lg:block",
                rail && "ml-0 mt-1"
              )}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        <nav data-lenis-prevent className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-2 py-3">
          {!rail && (
            <div className="mb-3 grid grid-cols-3 gap-1 rounded-xl border border-os-line bg-os-surface-inset/80 p-1">
              {(
                [
                  { id: "gym", label: "Gym", icon: Dumbbell },
                  { id: "store", label: "Store", icon: Package },
                  { id: "staff", label: "Staff", icon: Users },
                ] as const
              ).map((m) => {
                const MIcon = m.icon;
                const active = sidebarMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSidebarMode(m.id)}
                    className={cn(
                      "inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-semibold transition-all",
                      active
                        ? "bg-gradient-to-b from-os-accent to-[#0070d6] text-white shadow-[0_2px_10px_rgba(10,140,255,0.35)]"
                        : "text-os-muted hover:bg-os-raised/60 hover:text-os-text"
                    )}
                  >
                    <MIcon className="h-3 w-3 shrink-0" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          )}
          {(sidebarMode === "gym"
            ? groups.filter((g) => g.label !== "Store")
            : sidebarMode === "store"
              ? groups.filter((g) => g.label === "Store")
              : [
                  {
                    label: "Staff",
                    items: [
                      { href: "/owner/staff", label: "Staff Directory", icon: Users },
                      { href: "/owner/attendance?tab=staff", label: "Attendance & Shifts", icon: CalendarCheck },
                      { href: "/owner/staff#payroll", label: "Payroll & Advances", icon: Wallet },
                      { href: "/owner/pt", label: "Trainers & PT", icon: Dumbbell },
                      { href: "/owner/audit", label: "Staff Activity Log", icon: FileText },
                    ],
                  },
                ]
          ).map((group, gi) => (
            <div key={group.label} className={cn(gi > 0 && "mt-1")}>
              {rail ? (
                gi > 0 && <div className="mx-2 my-2 border-t border-os-line" />
              ) : (
                <p className="px-2 pt-3 pb-1.5 text-[10px] font-bold tracking-[0.18em] text-os-muted uppercase">
                  {group.label}
                </p>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const { href, label, icon: Icon } = item;
                  const badge = "badge" in item ? item.badge : undefined;
                  const active = activeHref === href;
                  const row = (
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      title={rail ? label : undefined}
                      className={cn(
                        "group relative flex items-center rounded-lg text-[13px] font-medium transition-colors",
                        rail ? "justify-center px-0 py-2.5" : "gap-3 px-2.5 py-2",
                        active
                          ? "bg-os-accent/12 text-os-text"
                          : "text-os-secondary hover:bg-os-raised hover:text-os-text"
                      )}
                    >
                      <span
                        className={cn(
                          "absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-os-accent transition-opacity",
                          active ? "opacity-100" : "opacity-0"
                        )}
                      />
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0",
                          active
                            ? "text-os-accent"
                            : "text-os-muted group-hover:text-os-secondary"
                        )}
                      />
                      {!rail && <span className="truncate">{label}</span>}
                      {!rail && badge === "live" && (
                        <span className="ml-auto rounded-full bg-os-warning/15 px-1.5 py-0.5 text-[9px] font-bold text-os-warning">
                          LIVE
                        </span>
                      )}
                      {rail && badge === "live" && (
                        <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-os-warning" />
                      )}
                    </Link>
                  );
                  return <div key={`${label}:${href}`}>{row}</div>;
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className={cn("border-t border-os-line p-3", rail && "px-2")}>
          {rail ? (
            <form action={logout} className="flex justify-center">
              <button
                type="submit"
                aria-label="Logout"
                title="Logout"
                className="rounded-md p-2 text-os-muted transition hover:bg-os-raised hover:text-os-text"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-os-accent/30 bg-os-accent/10 text-xs font-bold text-os-accent">
                {initials}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-os-text">{user.name}</p>
                <p className="text-[10px] tracking-wide text-os-muted uppercase">{user.role}</p>
              </div>
              <form action={logout}>
                <button
                  type="submit"
                  aria-label="Logout"
                  title="Logout"
                  className="rounded-md p-2 text-os-muted transition hover:bg-os-raised hover:text-os-text"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </form>
            </div>
          )}
        </div>
      </>
    );
  };

  return (
    <div
      data-os
      className="os-app-bg flex min-h-dvh flex-col text-os-text lg:h-dvh lg:flex-row lg:overflow-hidden"
    >
      <CommandPalette role={user.role} perms={perms} />

      {/* Desktop rail */}
      <aside
        className={cn(
          "os-sidebar z-40 hidden shrink-0 flex-col border-r border-os-line transition-[width] duration-300 lg:flex lg:h-dvh lg:overflow-hidden",
          collapsed ? "w-[72px]" : "w-[264px]"
        )}
      >
        {navContent()}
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
          <aside className="os-sidebar animate-slide-right absolute inset-y-0 left-0 flex h-full w-72 max-w-[85vw] flex-col overflow-hidden border-r border-os-line shadow-2xl">
            {navContent({ mobile: true })}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col lg:h-dvh lg:overflow-hidden">
        <header className="os-glass sticky top-0 z-30 shrink-0 border-b border-os-line lg:static">
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-os-accent/45 to-transparent"
          />
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setDrawerOpen(true)}
              className="rounded-lg border border-os-line bg-os-raised/60 p-2 text-os-secondary lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <span className="truncate text-[13px] font-semibold text-os-text sm:hidden">
              {crumb}
            </span>

            {/* Breadcrumb */}
            <div className="hidden min-w-0 items-center gap-1.5 text-[12px] md:flex">
              <span className="text-os-muted">FREAK OS</span>
              <ChevronRight className="h-3 w-3 text-os-muted" />
              <span className="truncate font-semibold text-os-text">{crumb}</span>
            </div>

            {/* Global search */}
            <div className="relative hidden flex-1 sm:block md:mx-2 md:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-os-muted" />
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => hits.length && setSearchOpen(true)}
                onBlur={() => setTimeout(() => setSearchOpen(false), 150)}
                type="search"
                placeholder="Search members…  ( / )"
                className="os-focus h-9 w-full rounded-lg border border-os-line bg-os-raised/60 pl-9 pr-14 text-[13px] text-os-text placeholder:text-os-muted"
              />
              <kbd className="pointer-events-none absolute top-1/2 right-2 hidden -translate-y-1/2 rounded border border-os-line px-1.5 py-0.5 text-[10px] text-os-muted sm:block">
                ⌘K
              </kbd>
              {searchOpen && query.trim().length >= 2 && (
                <div className="absolute top-full right-0 left-0 z-50 mt-2 overflow-hidden rounded-xl border border-os-line bg-os-surface shadow-2xl">
                  {hits.length === 0 ? (
                    <p className="px-4 py-3 text-[12px] text-os-muted">No member found</p>
                  ) : (
                    hits.map((h) => (
                      <button
                        key={h.id}
                        type="button"
                        onMouseDown={() => {
                          setSearchOpen(false);
                          setQuery("");
                          router.push(`/owner/members/${h.id}`);
                        }}
                        className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left transition hover:bg-os-raised"
                      >
                        <span>
                          <span className="block text-[12px] font-semibold text-os-text">{h.name}</span>
                          <span className="block text-[10px] text-os-muted">
                            {h.memberCode}
                            {h.phone ? ` · +91 ${h.phone}` : ""}
                          </span>
                        </span>
                        <Search className="h-3.5 w-3.5 text-os-muted" />
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <div className="ml-auto flex items-center gap-2">
              {/* Branch scope (informational — CRM data is gym-wide) */}
              <div
                className="hidden items-center gap-2 rounded-lg border border-os-line bg-os-raised/60 px-3 py-2 text-[12px] text-os-secondary sm:flex"
                title="All CRM pages show combined data for every branch of this gym"
              >
                <MapPin className="h-3.5 w-3.5 text-os-accent" />
                <span className="max-w-28 truncate">{branchLabel}</span>
              </div>

              <ThemeToggle />

              {/* Quick Add */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setQuickOpen((o) => !o);
                    setBranchOpen(false);
                  }}
                  className="os-focus inline-flex items-center gap-1.5 rounded-lg bg-os-accent px-3 py-2 text-[12px] font-semibold text-[#031018] transition hover:bg-os-accent-strong"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Quick Add</span>
                  <ChevronDown className="h-3 w-3" />
                </button>
                {quickOpen && (
                  <div className="absolute top-full right-0 z-50 mt-2 w-52 overflow-hidden rounded-xl border border-os-line bg-os-surface shadow-2xl">
                    {visibleQuick.length === 0 ? (
                      <p className="px-4 py-3 text-[12px] text-os-muted">
                        No quick actions for your role
                      </p>
                    ) : (
                      visibleQuick.map(({ href, label, icon: Icon }) => (
                        <Link
                          key={href}
                          href={href}
                          onClick={() => setQuickOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2.5 text-[12px] text-os-secondary transition hover:bg-os-raised hover:text-os-text"
                        >
                          <Icon className="h-3.5 w-3.5 text-os-accent" /> {label}
                        </Link>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Needs Attention (separate alert icon + count) */}
              <Link
                href="/owner/attention"
                aria-label="Needs attention"
                title="Needs Attention"
                className="relative rounded-lg border border-os-line bg-os-raised/60 p-2 text-os-secondary transition hover:text-os-text"
              >
                <AlertTriangle className="h-4 w-4 text-os-warning" />
                {attentionCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-os-warning px-1 text-[9px] font-bold text-black">
                    {attentionCount > 9 ? "9+" : attentionCount}
                  </span>
                )}
              </Link>

              {/* Notifications (separate bell icon + scrollable dropdown) */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((o) => !o);
                    setProfileOpen(false);
                    setQuickOpen(false);
                    setBranchOpen(false);
                  }}
                  aria-label="Notifications"
                  title="Notifications"
                  aria-haspopup="menu"
                  aria-expanded={notifOpen}
                  className="relative rounded-lg border border-os-line bg-os-raised/60 p-2 text-os-secondary transition hover:text-os-text"
                >
                  <Bell className="h-4 w-4" />
                  {unreadNotifCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-os-accent px-1 text-[9px] font-bold text-white">
                      {unreadNotifCount > 9 ? "9+" : unreadNotifCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl border border-os-line-strong bg-os-surface shadow-2xl z-50 overflow-hidden"
                  >
                    <div className="flex items-center justify-between border-b border-os-line px-3.5 py-2.5">
                      <span className="text-[12px] font-semibold text-os-text">
                        Notifications
                      </span>
                      {unreadNotifCount > 0 && (
                        <span className="rounded-full bg-os-accent/15 px-2 py-0.5 text-[10px] font-bold text-os-accent">
                          {unreadNotifCount} unread
                        </span>
                      )}
                    </div>

                    <div className="max-h-72 overflow-y-auto divide-y divide-os-line/60">
                      {notifications.length > 0 ? (
                        notifications.map((n) => (
                          <Link
                            key={n.id}
                            href="/owner/notifications"
                            onClick={() => setNotifOpen(false)}
                            className={cn(
                              "block px-3.5 py-2.5 transition hover:bg-os-raised",
                              !n.read && "border-l-2 border-os-accent bg-os-accent/12"
                            )}
                          >
                            <div className="flex items-start gap-2">
                              <span
                                className={cn(
                                  "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                                  n.read ? "bg-transparent" : "bg-os-accent shadow-[0_0_8px_rgba(10,140,255,0.9)]"
                                )}
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-[12px] font-medium text-os-text truncate">
                                  {n.title}
                                </p>
                                {n.body && (
                                  <p className="mt-0.5 text-[11px] text-os-muted line-clamp-2">
                                    {n.body}
                                  </p>
                                )}
                              </div>
                            </div>
                          </Link>
                        ))
                      ) : (
                        <div className="px-4 py-8 text-center">
                          <Bell className="mx-auto h-6 w-6 text-os-muted/50" />
                          <p className="mt-2 text-[12px] font-medium text-os-secondary">
                            No notifications yet
                          </p>
                          <p className="mt-0.5 text-[11px] text-os-muted">
                            System updates, receipts, and messages will show here.
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="border-t border-os-line bg-os-raised/40 p-2">
                      <Link
                        href="/owner/notifications"
                        onClick={() => setNotifOpen(false)}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-[12px] font-semibold text-os-accent transition hover:bg-os-accent/10"
                      >
                        Go to Notifications →
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              {/* Profile menu */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen((o) => !o);
                    setNotifOpen(false);
                    setQuickOpen(false);
                    setBranchOpen(false);
                  }}
                  aria-haspopup="menu"
                  aria-expanded={profileOpen}
                  className="flex items-center gap-2 rounded-full border border-os-line bg-os-raised/60 p-1 transition hover:border-os-line-strong sm:pr-2.5"
                >
                  <span className="flex h-7 w-7 items-center justify-center rounded-full border border-os-accent/30 bg-os-accent/10 text-[11px] font-bold text-os-accent">
                    {initials}
                  </span>
                  <span className="hidden text-[12px] font-medium text-os-secondary sm:block">
                    {user.name.split(" ")[0]}
                  </span>
                  <ChevronDown className="hidden h-3 w-3 text-os-muted sm:block" />
                </button>

                {profileOpen && (
                  <>
                    <button
                      type="button"
                      aria-label="Close profile menu"
                      onClick={() => setProfileOpen(false)}
                      className="fixed inset-0 z-40 cursor-default"
                    />
                    <div className="absolute top-full right-0 z-50 mt-2 w-60 overflow-hidden rounded-xl border border-os-line bg-os-surface shadow-2xl">
                      <div className="flex items-center gap-2.5 border-b border-os-line px-4 py-3">
                        <span className="flex h-9 w-9 items-center justify-center rounded-full border border-os-accent/30 bg-os-accent/10 text-[11px] font-bold text-os-accent">
                          {initials}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[12.5px] font-semibold text-os-text">{user.name}</p>
                          <p className="text-[10px] tracking-wide text-os-muted uppercase">{user.role}</p>
                        </div>
                      </div>
                      <div className="p-1.5">
                        {[
                          { href: "/owner/apps", label: "Apps & Software", icon: Settings },
                          { href: "/owner/website", label: "Website CMS", icon: Settings },
                          { href: "/owner/approvals", label: "Approvals", icon: Settings },
                          { href: "/owner/history", label: "History", icon: Settings },
                          { href: "/owner/settings", label: "Settings", icon: Settings },
                          { href: "/owner/help", label: "Help & support", icon: LifeBuoy },
                        ].map(({ href, label, icon: Icon }) => (
                          <Link
                            key={href}
                            href={href}
                            onClick={() => setProfileOpen(false)}
                            className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12px] text-os-secondary transition hover:bg-os-raised hover:text-os-text"
                          >
                            <Icon className="h-3.5 w-3.5 text-os-muted" /> {label}
                          </Link>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            setProfileOpen(false);
                            setShortcutsOpen(true);
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12px] text-os-secondary transition hover:bg-os-raised hover:text-os-text"
                        >
                          <Keyboard className="h-3.5 w-3.5 text-os-muted" /> Keyboard shortcuts
                        </button>
                      </div>
                      <form action={logout} className="border-t border-os-line p-1.5">
                        <button
                          type="submit"
                          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12px] text-os-secondary transition hover:bg-os-danger-soft hover:text-os-danger"
                        >
                          <LogOut className="h-3.5 w-3.5" /> Log out
                        </button>
                      </form>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </header>

        <main
          ref={mainRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-10 pt-5 sm:px-6 lg:px-8"
        >
          <div ref={mainContentRef}>{children}</div>
        </main>
      </div>

      {/* Keyboard shortcuts sheet */}
      {shortcutsOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <button
            type="button"
            aria-label="Close shortcuts"
            onClick={() => setShortcutsOpen(false)}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />
          <div className="animate-scale-in relative w-full max-w-md rounded-2xl border border-os-line bg-os-surface p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-os-text">Keyboard shortcuts</h2>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                aria-label="Close"
                className="rounded-md p-1.5 text-os-muted hover:text-os-text"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ul className="mt-4 space-y-2 text-[12px] text-os-secondary">
              {[
                ["Ctrl / ⌘ + K", "Command palette"],
                ["/", "Search members"],
                ["[", "Collapse / expand sidebar"],
                ["g then d", "Dashboard"],
                ["g then m", "Members"],
                ["g then b", "Billing"],
                ["g then a", "Attendance"],
                ["g then l", "Leads"],
                ["g then r", "Reports"],
                ["?", "This shortcuts sheet"],
              ].map(([keys, label]) => (
                <li key={label} className="flex items-center justify-between gap-3">
                  <span>{label}</span>
                  <kbd className="rounded border border-os-line bg-os-inset px-2 py-0.5 font-mono text-[10px] text-os-text">
                    {keys}
                  </kbd>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

    </div>
  );
}

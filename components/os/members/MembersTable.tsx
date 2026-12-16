"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  CreditCard,
  LayoutGrid,
  List,
  MessageCircle,
  MoreVertical,
  Phone,
  Search,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import { formatDateIST, formatINR } from "@/lib/os/format";
import { daysBetween, todayIST } from "@/lib/os/membership";
import type { MemberListRow } from "@/lib/os/members";
import {
  Avatar,
  Badge,
  EmptyState,
  type BadgeTone,
} from "@/components/os/ui";
import { cn } from "@/lib/utils";

const STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  active: { label: "Active", tone: "success" },
  expiring_soon: { label: "Expiring", tone: "warning" },
  expired: { label: "Expired", tone: "danger" },
  frozen: { label: "Frozen", tone: "accent" },
  trial: { label: "Trial", tone: "accent" },
  blocked: { label: "Blocked", tone: "danger" },
  inactive: { label: "Inactive", tone: "muted" },
  cancelled: { label: "Cancelled", tone: "muted" },
};

type QuickFilter =
  | "all"
  | "active"
  | "expiring_today"
  | "expiring_3d"
  | "expired"
  | "dues"
  | "birthdays";

type SortBy =
  | "expiring"
  | "newest"
  | "dues"
  | "expiry_asc"
  | "expiry_desc"
  | "plan_start"
  | "updated"
  | "name";

const QUICK_FILTERS: { value: QuickFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "expiring_today", label: "Expiring today" },
  { value: "expiring_3d", label: "1–3 days" },
  { value: "expired", label: "Expired" },
  { value: "dues", label: "Dues" },
  { value: "birthdays", label: "Birthdays" },
];

const SELECT_CLASS =
  "h-9 rounded-lg border border-os-line bg-os-inset px-2.5 text-[12px] text-os-text outline-none transition focus:border-os-accent";

function expiryPill(row: MemberListRow, today: string) {
  if (!row.planEnd) {
    return { text: "No plan", cls: "border-white/10 bg-white/[0.04] text-os-muted" };
  }
  if (row.planEnd === today) {
    return { text: "Expires today", cls: "border-amber-400/35 bg-amber-400/15 text-amber-300" };
  }
  if (row.planEnd > today) {
    const left = daysBetween(today, row.planEnd) - 1;
    if (left <= 3) {
      return { text: `${left}d left`, cls: "border-amber-400/35 bg-amber-400/15 text-amber-300" };
    }
    if (left <= 7) {
      return { text: `${left}d left`, cls: "border-amber-400/25 bg-amber-400/10 text-amber-200" };
    }
    return { text: "Active", cls: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" };
  }
  return { text: "Expired", cls: "border-rose-500/30 bg-rose-500/10 text-rose-300" };
}

export default function MembersTable({
  rows,
  planNames = [],
  initialStatus = "all",
  demo = false,
}: {
  rows: MemberListRow[];
  planNames?: string[];
  initialStatus?: string;
  demo?: boolean;
}) {
  const today = todayIST();
  const todayMmDd = today.slice(5);

  const [view, setView] = useState<"cards" | "table">("cards");
  const [query, setQuery] = useState("");
  const [quick, setQuick] = useState<QuickFilter>("all");
  const [statusFilter, setStatusFilter] = useState(initialStatus || "all");
  const [planFilter, setPlanFilter] = useState("all");
  const [genderFilter, setGenderFilter] = useState("all");
  const [sortBy, setSortBy] = useState<SortBy>("expiring");
  const [limit, setLimit] = useState(36);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const nonDeletedCount = useMemo(
    () => rows.filter((r) => !r.isDeleted).length,
    [rows]
  );

  const planOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const p of planNames) {
      if (p && !seen.has(p)) {
        seen.add(p);
        list.push(p);
      }
    }
    for (const r of rows) {
      if (r.planName && !seen.has(r.planName)) {
        seen.add(r.planName);
        list.push(r.planName);
      }
    }
    return list;
  }, [rows, planNames]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rows.filter((row) => {
      if (statusFilter !== "include_blocked_deleted" && row.isDeleted) {
        return false;
      }

      if (q) {
        const hit =
          row.name.toLowerCase().includes(q) ||
          (row.phone ?? "").includes(q) ||
          row.memberCode.toLowerCase().includes(q);
        if (!hit) return false;
      }

      if (quick === "active" && row.status !== "active" && row.status !== "expiring_soon") return false;
      if (quick === "expiring_today" && row.planEnd !== today) return false;
      if (quick === "expiring_3d") {
        if (!row.planEnd || row.planEnd < today) return false;
        const left = daysBetween(today, row.planEnd) - 1;
        if (left > 3) return false;
      }
      if (quick === "expired" && row.status !== "expired") return false;
      if (quick === "dues" && !row.hasDues && !(row.dueAmount && row.dueAmount > 0)) return false;
      if (quick === "birthdays" && (!row.dob || row.dob.slice(5) !== todayMmDd)) return false;

      const hasDue = Boolean(row.hasDues) || (row.dueAmount ?? 0) > 0;
      const planLeft =
        row.planEnd && row.planEnd > today ? daysBetween(today, row.planEnd) - 1 : null;
      const planAgo =
        row.planEnd && row.planEnd < today ? daysBetween(row.planEnd, today) - 1 : null;
      const ptLeft =
        row.ptEnd && row.ptEnd > today ? daysBetween(today, row.ptEnd) - 1 : null;

      switch (statusFilter) {
        case "all":
        case "include_blocked_deleted":
          break;
        case "active":
          if (row.status !== "active" && row.status !== "expiring_soon") return false;
          break;
        case "expired":
          if (row.status !== "expired") return false;
          break;
        case "frozen":
          if (row.status !== "frozen") return false;
          break;
        case "unpaid":
          if (!hasDue) return false;
          break;
        case "paid":
          if (hasDue) return false;
          break;
        case "expiring_today":
          if (row.planEnd !== today) return false;
          break;
        case "expiring_1_3":
          if (planLeft === null || planLeft < 1 || planLeft > 3) return false;
          break;
        case "expiring_4_7":
          if (planLeft === null || planLeft < 4 || planLeft > 7) return false;
          break;
        case "expiring_8_15":
          if (planLeft === null || planLeft < 8 || planLeft > 15) return false;
          break;
        case "expired_1_3":
          if (planAgo === null || planAgo < 1 || planAgo > 3) return false;
          break;
        case "expired_4_7":
          if (planAgo === null || planAgo < 4 || planAgo > 7) return false;
          break;
        case "birthday_today":
          if (!row.dob || row.dob.slice(5) !== todayMmDd) return false;
          break;
        case "blocked":
          if (row.status !== "blocked") return false;
          break;
        case "biometric":
          if (!row.hasBiometric) return false;
          break;
        case "pt_expiring_today":
          if (row.ptEnd !== today) return false;
          break;
        case "pt_expiring_1_3":
          if (ptLeft === null || ptLeft < 1 || ptLeft > 3) return false;
          break;
        case "pt_expiring_4_7":
          if (ptLeft === null || ptLeft < 4 || ptLeft > 7) return false;
          break;
        case "pt_expiring_8_15":
          if (ptLeft === null || ptLeft < 8 || ptLeft > 15) return false;
          break;
        case "pt_active":
          if (!row.hasActivePt) return false;
          break;
        case "pt_expired":
          if (!row.hasPt || row.hasActivePt) return false;
          break;
        case "pt_all":
          if (!row.hasPt) return false;
          break;
        default:
          if (row.status !== statusFilter) return false;
      }

      if (planFilter !== "all" && row.planName !== planFilter) return false;
      if (genderFilter !== "all" && (row.gender ?? "").toLowerCase() !== genderFilter) return false;

      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (sortBy === "newest") return b.joinedOn.localeCompare(a.joinedOn);
      if (sortBy === "dues") return (b.dueAmount ?? 0) - (a.dueAmount ?? 0);
      if (sortBy === "expiry_asc") {
        if (!a.planEnd && !b.planEnd) return 0;
        if (!a.planEnd) return 1;
        if (!b.planEnd) return -1;
        return a.planEnd.localeCompare(b.planEnd);
      }
      if (sortBy === "expiry_desc") {
        if (!a.planEnd && !b.planEnd) return 0;
        if (!a.planEnd) return 1;
        if (!b.planEnd) return -1;
        return b.planEnd.localeCompare(a.planEnd);
      }
      if (sortBy === "plan_start") {
        if (!a.planStart && !b.planStart) return 0;
        if (!a.planStart) return 1;
        if (!b.planStart) return -1;
        return b.planStart.localeCompare(a.planStart);
      }
      if (sortBy === "updated") {
        const au = a.updatedAt ?? a.joinedOn;
        const bu = b.updatedAt ?? b.joinedOn;
        return bu.localeCompare(au);
      }
      // expiring soon first: active/expiring >= today sorted ascending, then expired/no-plan
      const aActive = a.planEnd && a.planEnd >= today ? 0 : 1;
      const bActive = b.planEnd && b.planEnd >= today ? 0 : 1;
      if (aActive !== bActive) return aActive - bActive;
      if (a.planEnd && b.planEnd) return a.planEnd.localeCompare(b.planEnd);
      return a.planEnd ? -1 : b.planEnd ? 1 : 0;
    });
  }, [rows, query, quick, statusFilter, planFilter, genderFilter, sortBy, today, todayMmDd]);

  const visible = filtered.slice(0, limit);

  return (
    <div className="space-y-4">
      {/* Filter bar */}
      <div className="space-y-3 rounded-2xl border border-os-line bg-os-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_FILTERS.map((f) => {
              const active = quick === f.value;
              return (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => {
                    setQuick(f.value);
                    setLimit(36);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition",
                    active
                      ? "border-os-accent bg-os-accent-soft text-os-accent"
                      : "border-os-line bg-os-inset text-os-secondary hover:text-os-text"
                  )}
                >
                  {active && <Check className="h-3 w-3" />}
                  {f.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <Badge tone="muted" className="tabular-nums">
              {filtered.length} / {statusFilter === "include_blocked_deleted" ? rows.length : nonDeletedCount}
            </Badge>
            <div className="inline-flex rounded-lg border border-os-line bg-os-inset p-0.5">
              <button
                type="button"
                onClick={() => setView("cards")}
                aria-label="Card view"
                className={cn(
                  "rounded-md p-1.5 transition",
                  view === "cards" ? "bg-os-accent text-white" : "text-os-muted hover:text-os-text"
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setView("table")}
                aria-label="Table view"
                className={cn(
                  "rounded-md p-1.5 transition",
                  view === "table" ? "bg-os-accent text-white" : "text-os-muted hover:text-os-text"
                )}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          <label className="relative flex items-center lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-os-muted" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLimit(36);
              }}
              type="search"
              placeholder="Search name, mobile or membership ID…"
              className="os-input h-9 pl-9 text-[12px]"
            />
          </label>

          <select
            aria-label="Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setLimit(36);
            }}
            className={SELECT_CLASS}
          >
            <option value="all">Status: All members</option>
            <option value="active">Active</option>
            <option value="expired">Expired</option>
            <option value="frozen">Frozen membership</option>
            <option value="unpaid">Unpaid</option>
            <option value="paid">Paid</option>
            <option value="expiring_1_3">Expiring in 1–3 days</option>
            <option value="expiring_4_7">Expiring in 4–7 days</option>
            <option value="expiring_8_15">Expiring in 8–15 days</option>
            <option value="expired_1_3">Expired 1–3 days ago</option>
            <option value="expired_4_7">Expired 4–7 days ago</option>
            <option value="birthday_today">Birthday today</option>
            <option value="expiring_today">Expiring today</option>
            <option value="blocked">Blocked</option>
            <option value="biometric">Biometric registered</option>
            <option value="pt_expiring_today">PT expiring today</option>
            <option value="pt_expiring_1_3">PT expiring in 1–3 days</option>
            <option value="pt_expiring_4_7">PT expiring in 4–7 days</option>
            <option value="pt_expiring_8_15">PT expiring in 8–15 days</option>
            <option value="pt_active">Active PT plans</option>
            <option value="pt_expired">Expired PT plans</option>
            <option value="pt_all">All PT plans</option>
            <option value="include_blocked_deleted">Include blocked and deleted</option>
          </select>

          <select
            aria-label="Plan"
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value)}
            className={SELECT_CLASS}
          >
            <option value="all">Plan: Any plan</option>
            {planOptions.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            aria-label="Gender"
            value={genderFilter}
            onChange={(e) => setGenderFilter(e.target.value)}
            className={SELECT_CLASS}
          >
            <option value="all">Gender: Any</option>
            <option value="male">Male</option>
            <option value="female">Female</option>
          </select>

          <select
            aria-label="Sort by"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortBy)}
            className={SELECT_CLASS}
          >
            <option value="expiring">Sort: Expiring soon first</option>
            <option value="newest">Newest first</option>
            <option value="dues">Highest dues</option>
            <option value="expiry_asc">Expiry date (earliest)</option>
            <option value="expiry_desc">Expiry date (latest)</option>
            <option value="plan_start">Plan start date</option>
            <option value="updated">Recently updated</option>
            <option value="name">Name A–Z</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-os-line bg-os-surface">
          <EmptyState
            icon={Users}
            title="No member found"
            hint="Change your search or filter, or add a new member."
            action={
              <Link href="/owner/members/new" className="os-btn os-btn-primary os-btn-sm">
                Add member
              </Link>
            }
          />
        </div>
      ) : view === "cards" ? (
        <>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((row) => {
              const s = STATUS[row.status] ?? STATUS.inactive;
              const pill = expiryPill(row, today);
              const due = row.dueAmount ?? 0;
              const digits = (row.phone ?? "").replace(/\D/g, "").slice(-10);

              return (
                <div
                  key={row.id}
                  className="group/card flex flex-col justify-between rounded-2xl border border-os-line bg-os-surface p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-os-line-strong hover:shadow-[0_12px_28px_-14px_rgba(0,0,0,0.7)]"
                >
                  <div>
                    {/* Card top: avatar + name + code/gender */}
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/owner/members/${row.id}`}
                        className="flex min-w-0 items-center gap-3 group"
                      >
                        <Avatar
                          name={row.name}
                          src={row.photoUrl}
                          accent={row.status === "active"}
                          className="h-11 w-11 shrink-0 text-xs"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-[14px] font-semibold text-os-text group-hover:text-os-accent">
                            {row.name}
                          </p>
                          <p className="truncate text-[11px] text-os-muted capitalize">
                            #{row.memberCode.replace(/^FRK-/, "")}
                            {row.gender ? ` · ${row.gender}` : ""}
                          </p>
                        </div>
                      </Link>
                      <div className="relative flex shrink-0 items-center gap-1.5">
                        {row.isDeleted ? (
                          <Badge tone="danger" dot>
                            Deleted
                          </Badge>
                        ) : (
                          <Badge tone={s.tone} dot>
                            {s.label}
                          </Badge>
                        )}
                        <button
                          type="button"
                          aria-label={`Quick actions for ${row.name}`}
                          onClick={() =>
                            setOpenMenuId((cur) => (cur === row.id ? null : row.id))
                          }
                          className="rounded-lg p-1 text-os-muted transition hover:bg-os-inset hover:text-os-text"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>
                        {openMenuId === row.id && (
                          <div
                            onMouseLeave={() => setOpenMenuId(null)}
                            className="absolute right-0 top-8 z-20 w-44 rounded-xl border border-os-line bg-os-raised p-1.5 shadow-xl"
                          >
                            <Link
                              href={`/owner/members/${row.id}`}
                              onClick={() => setOpenMenuId(null)}
                              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12px] text-os-text hover:bg-os-inset"
                            >
                              <UserCheck className="h-3.5 w-3.5 text-os-accent" />
                              View profile
                            </Link>
                            <Link
                              href={`/owner/members/${row.id}/card`}
                              onClick={() => setOpenMenuId(null)}
                              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12px] text-os-text hover:bg-os-inset"
                            >
                              <CreditCard className="h-3.5 w-3.5 text-os-secondary" />
                              ID card & QR
                            </Link>
                            <Link
                              href={`/owner/members/${row.id}?tab=billing`}
                              onClick={() => setOpenMenuId(null)}
                              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12px] text-os-text hover:bg-os-inset"
                            >
                              <Wallet className="h-3.5 w-3.5 text-amber-300" />
                              {due > 0 ? "Collect due" : "Renew / Billing"}
                            </Link>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* 3-col membership summary */}
                    <div className="mt-3.5 grid grid-cols-3 gap-2.5 rounded-xl border border-os-line/60 bg-os-inset/50 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="text-[10px] font-medium uppercase tracking-wider text-os-muted">
                          Membership
                        </p>
                        <span
                          className={cn(
                            "mt-1 inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-semibold",
                            pill.cls
                          )}
                        >
                          {pill.text}
                        </span>
                        {row.planName && (
                          <p className="mt-1 truncate text-[10px] text-os-muted">
                            {row.planName}
                          </p>
                        )}
                      </div>

                      <div className="min-w-0">
                        <p className="text-[10px] font-medium uppercase tracking-wider text-os-muted">
                          Expires
                        </p>
                        <p className="mt-1.5 truncate text-[12px] font-semibold text-os-text tabular-nums">
                          {row.planEnd ? formatDateIST(row.planEnd) : "—"}
                        </p>
                      </div>

                      <div className="min-w-0">
                        <p className="text-[10px] font-medium uppercase tracking-wider text-os-muted">
                          Due
                        </p>
                        {due > 0 ? (
                          <p className="mt-1.5 truncate text-[12px] font-semibold text-amber-300 tabular-nums">
                            {formatINR(due)}
                          </p>
                        ) : (
                          <p className="mt-1.5 inline-flex items-center gap-1 text-[12px] font-semibold text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" /> Paid
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Card footer actions */}
                  <div className="mt-3.5 flex items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-2">
                      {digits ? (
                        <>
                          <a
                            href={`tel:+91${digits}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-os-line/80 bg-os-inset/60 px-2.5 py-1 text-[11px] font-semibold text-os-secondary transition hover:border-os-line-strong hover:text-os-text"
                          >
                            <Phone className="h-3 w-3" /> Call
                          </a>
                          <a
                            href={`https://wa.me/91${digits}?text=${encodeURIComponent(
                              `Hi ${row.name}, reminder from THE FREAK GYM.`
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-400 transition hover:bg-emerald-500/15 hover:text-emerald-300"
                          >
                            <MessageCircle className="h-3 w-3" /> WhatsApp
                          </a>
                        </>
                      ) : (
                        <span className="text-[11px] text-os-muted">No phone</span>
                      )}
                    </div>
                    <Link
                      href={`/owner/members/${row.id}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-os-accent/12 px-2.5 py-1 text-[11.5px] font-semibold text-os-accent transition hover:bg-os-accent/20"
                    >
                      Open <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>

          {filtered.length > visible.length && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setLimit((l) => l + 36)}
                className="os-btn os-btn-secondary os-btn-sm"
              >
                Show more ({filtered.length - visible.length} remaining)
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-os-line bg-os-surface">
          <div className="overflow-x-auto">
            <table className="os-table md:min-w-[760px]">
              <thead>
                <tr>
                  <th>Member</th>
                  <th className="hidden md:table-cell">Phone</th>
                  <th>Status</th>
                  <th className="hidden lg:table-cell">Joined</th>
                  <th className="hidden sm:table-cell">Plan ends</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((row) => {
                  const s = STATUS[row.status] ?? STATUS.inactive;
                  return (
                    <tr
                      key={row.id}
                      onClick={() => {
                        window.location.href = `/owner/members/${row.id}`;
                      }}
                      className="cursor-pointer"
                    >
                      <td>
                        <div className="flex items-center gap-2.5">
                          <Avatar name={row.name} src={row.photoUrl} accent={row.status === "active"} />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold text-os-text">
                              {row.name}
                            </p>
                            <p className="text-[10px] text-os-muted tabular-nums">
                              {row.memberCode}
                              {row.planName ? ` · ${row.planName}` : ""}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="hidden tabular-nums md:table-cell">
                        {row.phone ? `+91 ${row.phone}` : "—"}
                      </td>
                      <td>
                        <Badge tone={s.tone} dot>
                          {s.label}
                        </Badge>
                      </td>
                      <td className="hidden tabular-nums lg:table-cell">{formatDateIST(row.joinedOn)}</td>
                      <td className="hidden tabular-nums sm:table-cell">
                        {row.planEnd ? formatDateIST(row.planEnd) : "—"}
                      </td>
                      <td className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {row.phone && (
                            <>
                              <a
                                href={`tel:+91${row.phone.replace(/\D/g, "").slice(-10)}`}
                                aria-label={`Call ${row.name}`}
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex size-7 items-center justify-center rounded-lg border border-os-line bg-os-raised text-os-secondary transition hover:border-os-accent/50 hover:text-os-accent"
                              >
                                <Phone className="h-3.5 w-3.5" />
                              </a>
                              <a
                                href={`https://wa.me/91${row.phone.replace(/\D/g, "").slice(-10)}?text=${encodeURIComponent(
                                  `Hi ${row.name}, this is THE FREAK GYM.`
                                )}`}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`WhatsApp ${row.name}`}
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex size-7 items-center justify-center rounded-lg border border-emerald-400/30 bg-emerald-400/10 text-emerald-300 transition hover:bg-emerald-400/20"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                              </a>
                            </>
                          )}
                          <Link
                            href={`/owner/members/${row.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="os-btn os-btn-secondary os-btn-sm inline-flex"
                          >
                            View <ArrowUpRight className="h-3 w-3" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {filtered.length > visible.length && (
            <div className="flex justify-center border-t border-os-line py-3">
              <button
                type="button"
                onClick={() => setLimit((l) => l + 36)}
                className="os-btn os-btn-secondary os-btn-sm"
              >
                Show more ({filtered.length - visible.length} remaining)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

import type { Metadata } from "next";
import { CalendarClock, CheckCircle2, Cake, Copy, Plus, Users, Wallet } from "lucide-react";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import {
  listBatches,
  listDeletedMembers,
  listDuplicateSuspects,
  listMembers,
  listUpcomingBirthdays,
  type BirthdayRow,
  type DeletedMemberRow,
  type DuplicateGroup,
  type MemberListRow,
} from "@/lib/os/members";
import { listStaff } from "@/lib/os/staff";
import MembersTable from "@/components/os/members/MembersTable";
import TrashPanel from "@/components/os/members/TrashPanel";
import PageHeader from "@/components/os/PageHeader";
import StatCard from "@/components/os/StatCard";
import BatchManager from "@/components/os/members/BatchManager";
import { ButtonLink } from "@/components/os/ui";
import type { BatchOption } from "@/lib/os/batch-types";

export const metadata: Metadata = { title: "Members" };

const DEMO: MemberListRow[] = [
  {
    id: "demo-1",
    memberCode: "FRK-0001",
    name: "Rahul Verma",
    phone: "9876543210",
    photoUrl: null,
    status: "active",
    joinedOn: "2026-09-12",
    planEnd: "2026-12-20",
    batchName: "Morning batch",
    hasDues: false,
  },
  {
    id: "demo-2",
    memberCode: "FRK-0002",
    name: "Priya Singh",
    phone: "9123456780",
    photoUrl: null,
    status: "expiring_soon",
    joinedOn: "2026-06-02",
    planEnd: "2026-12-16",
    batchName: "Evening batch",
    hasDues: false,
  },
  {
    id: "demo-3",
    memberCode: "FRK-0003",
    name: "Amit Kumar",
    phone: "9988776655",
    photoUrl: null,
    status: "expired",
    joinedOn: "2026-03-18",
    planEnd: "2026-11-30",
    batchName: null,
    hasDues: true,
  },
  {
    id: "demo-4",
    memberCode: "FRK-0004",
    name: "Neha Sahu",
    phone: "9090909090",
    photoUrl: null,
    status: "frozen",
    joinedOn: "2026-10-05",
    planEnd: "2026-12-28",
    batchName: "Morning batch",
    hasDues: false,
  },
];

export default async function MembersPage() {
  const user = await requirePermission("members.view");

  let rows: MemberListRow[] = [];
  let batches: BatchOption[] = [];
  let birthdays: BirthdayRow[] = [];
  let duplicates: DuplicateGroup[] = [];
  let deleted: DeletedMemberRow[] = [];
  let trainers: { id: string; name: string }[] = [];
  let demo = false;

  if (user.gymId && isDbConfigured()) {
    demo = false;
    rows = [];
    batches = [];
    try {
      [rows, batches, birthdays, duplicates, deleted] = await Promise.all([
        listMembers(user.gymId),
        listBatches(user.gymId),
        listUpcomingBirthdays(user.gymId, 14).catch(() => []),
        listDuplicateSuspects(user.gymId).catch(() => []),
        listDeletedMembers(user.gymId).catch(() => []),
      ]);
      trainers = (await listStaff(user.gymId).catch(() => [])).map((s) => ({
        id: s.id,
        name: s.name ?? "Trainer",
      }));
    } catch {
      // keep the live empty state; a DB error must never show demo rows
    }
  } else {
    demo = true;
  }

  if (demo) {
    rows = DEMO;
    batches = [
      { id: "demo-b-1", name: "Morning batch", timing: "6–8 AM" },
      { id: "demo-b-2", name: "Evening batch", timing: "6–9 PM" },
    ];
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader
        eyebrow="Member Management"
        title={
          <>
            Members{" "}
            <span className="rounded-full bg-os-raised px-2.5 py-1 align-middle text-[11px] font-medium text-os-muted tabular-nums normal-case">
              {rows.length}
            </span>
          </>
        }
        subtitle="Admission, plans, attendance and payments — all in one place."
        actions={
          <ButtonLink href="/owner/members/new">
            <Plus className="h-4 w-4" /> Add member
          </ButtonLink>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Total members"
          value={String(rows.length)}
          hint="All time"
          icon={Users}
          accent="text-os-accent"
          href="/owner/members"
        />
        <StatCard
          label="Active"
          value={String(rows.filter((r) => r.status === "active").length)}
          hint="Currently training"
          icon={CheckCircle2}
          accent="text-os-success"
          href="/owner/attendance"
        />
        <StatCard
          label="Expiring soon"
          value={String(rows.filter((r) => r.status === "expiring_soon").length)}
          hint="Renewal follow-up"
          icon={CalendarClock}
          accent="text-os-warning"
          href="/owner/billing"
        />
        <StatCard
          label="With dues"
          value={String(rows.filter((r) => r.hasDues).length)}
          hint="Payment pending"
          icon={Wallet}
          accent="text-os-danger"
          href="/owner/billing"
        />
      </div>

      {!demo && (birthdays.length > 0 || duplicates.length > 0) && (
        <div className="grid gap-3 lg:grid-cols-2">
          {birthdays.length > 0 && (
            <div className="rounded-xl border border-os-line bg-os-surface p-4">
              <div className="flex items-center gap-2">
                <Cake className="h-4 w-4 text-os-warning" />
                <h2 className="text-sm font-semibold text-os-text">Upcoming birthdays</h2>
                <span className="rounded-full bg-os-raised px-2 py-0.5 text-[10px] text-os-muted">
                  next 14 days
                </span>
              </div>
              <ul className="mt-3 space-y-2">
                {birthdays.slice(0, 6).map((b) => (
                  <li key={b.memberId} className="flex items-center justify-between gap-3 text-[12px]">
                    <a
                      href={`/owner/members/${b.memberId}`}
                      className="truncate font-medium text-os-text hover:text-os-accent"
                    >
                      {b.name}
                      <span className="ml-1.5 font-mono text-[10px] text-os-muted">{b.memberCode}</span>
                    </a>
                    <span className="shrink-0 text-os-muted">
                      {b.daysUntil === 0 ? (
                        <span className="font-semibold text-os-warning">Today 🎂</span>
                      ) : b.daysUntil === 1 ? (
                        "Tomorrow"
                      ) : (
                        `${b.daysUntil} days`
                      )}
                      {b.turns > 0 ? ` · ${b.turns}th` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {duplicates.length > 0 && (
            <div className="rounded-xl border border-os-line bg-os-surface p-4">
              <div className="flex items-center gap-2">
                <Copy className="h-4 w-4 text-os-warning" />
                <h2 className="text-sm font-semibold text-os-text">Duplicate suspects</h2>
                <span className="rounded-full bg-os-raised px-2 py-0.5 text-[10px] text-os-muted">
                  {duplicates.length} group{duplicates.length > 1 ? "s" : ""}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-os-muted">
                Same name or same phone — verify before merging.
              </p>
              <ul className="mt-3 space-y-2">
                {duplicates.slice(0, 5).map((g) => (
                  <li key={g.key} className="rounded-lg border border-os-line bg-os-raised/50 px-3 py-2">
                    <p className="text-[10px] uppercase tracking-wider text-os-muted">
                      {g.key.startsWith("name:") ? "Same name" : "Same phone"}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                      {g.members.map((m) => (
                        <a
                          key={m.id}
                          href={`/owner/members/${m.id}`}
                          className="text-[12px] font-medium text-os-text hover:text-os-accent"
                        >
                          {m.name}{" "}
                          <span className="font-mono text-[10px] text-os-muted">{m.memberCode}</span>
                        </a>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <MembersTable rows={rows} demo={demo} />

      <BatchManager batches={batches} trainers={trainers} />

      {!demo && <TrashPanel deleted={deleted} />}

      {demo && (
        <p className="flex items-center gap-2 text-[11px] text-os-muted">
          <Users className="h-3.5 w-3.5" />
          Once the DB is connected, this list shows real members, including import/export.
        </p>
      )}
    </div>
  );
}

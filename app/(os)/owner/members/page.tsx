import type { Metadata } from "next";
import { CalendarClock, CheckCircle2, Cake, Copy, Plus, Users, Wallet } from "lucide-react";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import {
  listBatches,
  listDeletedMembers,
  listDuplicateSuspects,
  listMembers,
  listPlans,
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

export default async function MembersPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requirePermission("members.view");
  const sp = (await searchParams) ?? {};
  const initialStatus =
    typeof sp.status === "string"
      ? sp.status
      : Array.isArray(sp.status)
        ? sp.status[0]
        : "all";

  let rows: MemberListRow[] = [];
  let batches: BatchOption[] = [];
  let birthdays: BirthdayRow[] = [];
  let duplicates: DuplicateGroup[] = [];
  let deleted: DeletedMemberRow[] = [];
  let planNames: string[] = [];
  let trainers: { id: string; name: string }[] = [];
  let demo = false;

  if (user.gymId && isDbConfigured()) {
    demo = false;
    rows = [];
    batches = [];
    try {
      const [mRows, bRows, bdays, dupes, delRows, plans] = await Promise.all([
        listMembers(user.gymId, { includeDeleted: true }),
        listBatches(user.gymId),
        listUpcomingBirthdays(user.gymId, 14).catch(() => []),
        listDuplicateSuspects(user.gymId).catch(() => []),
        listDeletedMembers(user.gymId).catch(() => []),
        listPlans(user.gymId).catch(() => []),
      ]);
      rows = mRows;
      batches = bRows;
      birthdays = bdays;
      duplicates = dupes;
      deleted = delRows;
      planNames = plans.map((p) => p.name);
      trainers = (await listStaff(user.gymId).catch(() => [])).map((s) => ({
        id: s.id,
        name: s.name ?? "Trainer",
      }));
    } catch {
      // keep the live empty state; a DB error must never show demo rows
    }
  }

  const nonDeletedRows = rows.filter((r) => !r.isDeleted);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader
        eyebrow="Member Management"
        title={
          <>
            Members{" "}
            <span className="rounded-full bg-os-raised px-2.5 py-1 align-middle text-[11px] font-medium text-os-muted tabular-nums normal-case">
              {nonDeletedRows.length}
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
          value={String(nonDeletedRows.length)}
          hint="All time"
          icon={Users}
          accent="text-os-accent"
          href="/owner/members"
        />
        <StatCard
          label="Active"
          value={String(nonDeletedRows.filter((r) => r.status === "active").length)}
          hint="Currently training"
          icon={CheckCircle2}
          accent="text-os-success"
          href="/owner/attendance"
        />
        <StatCard
          label="Expiring soon"
          value={String(nonDeletedRows.filter((r) => r.status === "expiring_soon").length)}
          hint="Renewal follow-up"
          icon={CalendarClock}
          accent="text-os-warning"
          href="/owner/billing"
        />
        <StatCard
          label="With dues"
          value={String(nonDeletedRows.filter((r) => r.hasDues).length)}
          hint="Payment pending"
          icon={Wallet}
          accent="text-os-danger"
          href="/owner/billing"
        />
      </div>

      <MembersTable
        rows={rows}
        planNames={planNames}
        initialStatus={initialStatus}
        demo={demo}
      />

      {!demo && (birthdays.length > 0 || duplicates.length > 0) && (
        <div
          className={
            birthdays.length > 0 && duplicates.length > 0
              ? "grid gap-3 lg:grid-cols-2"
              : "grid gap-3 grid-cols-1"
          }
        >
          {birthdays.length > 0 && (
            <div className="rounded-xl border border-os-line bg-os-surface p-4">
              <div className="flex items-center gap-2">
                <Cake className="h-4 w-4 text-os-warning" />
                <h2 className="text-sm font-semibold text-os-text">Upcoming birthdays</h2>
                <span className="rounded-full bg-os-raised px-2 py-0.5 text-[10px] text-os-muted">
                  next 14 days
                </span>
              </div>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {birthdays.slice(0, 6).map((b) => (
                  <li
                    key={b.memberId}
                    className="flex items-center justify-between gap-3 rounded-lg border border-os-line/60 bg-os-raised/40 px-3 py-2 text-[12px]"
                  >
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
              <ul
                className={
                  birthdays.length > 0
                    ? "mt-3 space-y-2"
                    : "mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
                }
              >
                {duplicates.slice(0, 6).map((g) => (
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

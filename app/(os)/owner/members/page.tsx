import type { Metadata } from "next";
import { CalendarClock, CheckCircle2, Plus, Users, Wallet } from "lucide-react";
import { requirePermission } from "@/lib/auth/session";
import { isDbConfigured } from "@/lib/db/client";
import { listBatches, listMembers, type MemberListRow } from "@/lib/os/members";
import MembersTable from "@/components/os/members/MembersTable";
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
  let demo = false;

  if (user.gymId && isDbConfigured()) {
    try {
      [rows, batches] = await Promise.all([
        listMembers(user.gymId),
        listBatches(user.gymId),
      ]);
    } catch {
      demo = true;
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
        subtitle="Admission, plans, attendance aur payments — sab ek jagah."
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

      <MembersTable rows={rows} demo={demo} />

      <BatchManager batches={batches} />

      {demo && (
        <p className="flex items-center gap-2 text-[11px] text-os-muted">
          <Users className="h-3.5 w-3.5" />
          DB connect hone ke baad ye list real members dikhayegi (import/export bhi).
        </p>
      )}
    </div>
  );
}

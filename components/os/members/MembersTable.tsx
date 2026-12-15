"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, MessageCircle, Phone, Search, Users } from "lucide-react";
import { formatDateIST } from "@/lib/os/format";
import type { MemberListRow } from "@/lib/os/members";
import {
  Avatar,
  Badge,
  EmptyState,
  Segmented,
  type BadgeTone,
} from "@/components/os/ui";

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

type Filter = "all" | "active" | "expiring_soon" | "expired" | "frozen";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "expiring_soon", label: "Expiring" },
  { value: "expired", label: "Expired" },
  { value: "frozen", label: "Frozen" },
];

export default function MembersTable({
  rows,
  demo = false,
}: {
  rows: MemberListRow[];
  demo?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<Filter>("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      const matchStatus = status === "all" || row.status === status;
      const matchQuery =
        !q ||
        row.name.toLowerCase().includes(q) ||
        (row.phone ?? "").includes(q) ||
        row.memberCode.toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });
  }, [rows, query, status]);

  return (
    <div className="overflow-hidden rounded-2xl border border-os-line bg-os-surface">
      <div className="flex flex-col gap-3 border-b border-os-line px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between">
        <label className="relative flex w-full items-center lg:max-w-xs">
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-os-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            type="search"
            placeholder="Naam, phone ya member ID…"
            className="os-input pl-9"
          />
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <Segmented options={FILTERS} value={status} onChange={setStatus} />
          <Badge tone="muted" className="tabular-nums">
            {filtered.length} / {rows.length}
          </Badge>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No member found"
          hint="Change your search/filter, or add a new member."
          action={
            <Link href="/owner/members/new" className="os-btn os-btn-primary os-btn-sm">
              Add member
            </Link>
          }
        />
      ) : (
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
              {filtered.map((row) => {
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
                            {row.batchName ? ` · ${row.batchName}` : ""}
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
                              title="Call"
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
                              title="WhatsApp"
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
      )}

      {demo && (
        <p className="border-t border-os-line px-4 py-2.5 text-[10px] text-os-muted">
          Demo rows · connect DATABASE_URL to see real members.
        </p>
      )}
    </div>
  );
}
